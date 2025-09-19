"""
RAG Pipeline Wrapper for FastAPI Integration  
Fixed gRPC port configuration for Weaviate
"""

import os
import sys
import logging
import importlib.util
from typing import Dict, List, Any, Optional
from pathlib import Path

class RAGPipelineWrapper:
    """
    Wrapper class that imports your existing RAG pipeline with correct gRPC configuration
    """
    
    def __init__(self):
        self.logger = logging.getLogger(__name__)
        self.pipeline = None
        self.is_initialized = False
        self.RAGPipeline = None
        self.original_env = {}
        
    async def initialize(self) -> bool:
        """Initialize the RAG pipeline with correct gRPC configuration"""
        try:
            self.logger.info("Initializing RAG Pipeline...")
            
            # Step 1: Backup current environment
            self.original_env = dict(os.environ)
            
            # Step 2: Clear ALL FastAPI-related environment variables
            fastapi_vars = [
                'PORT', 'HOST', 'RELOAD', 'LOG_FILE', 'LOG_LEVEL',
                'ENVIRONMENT', 'DEBUG', 'FASTAPI_HOST', 'FASTAPI_PORT'
            ]
            
            for var in fastapi_vars:
                if var in os.environ:
                    del os.environ[var]
                    self.logger.debug(f"Removed FastAPI env var: {var}")
            
            # Step 3: Set the environment variables for Weaviate with correct ports
            google_api_key = self.original_env.get('GOOGLE_API_KEY', '')
            weaviate_host = self.original_env.get('WEAVIATE_HOST', 'localhost')
            weaviate_port = self.original_env.get('WEAVIATE_PORT', '8081')
            weaviate_scheme = self.original_env.get('WEAVIATE_SCHEME', 'http')
            hf_token = self.original_env.get('HUGGINGFACE_HUB_TOKEN', '')
            
            # Set environment variables that your RAG pipeline expects
            # Based on your docker ps output: gRPC is on port 50052
            essential_env_vars = {
                'GOOGLE_API_KEY': google_api_key,
                
                # Weaviate configuration with correct ports
                'WEAVIATE_URL': f"{weaviate_scheme}://{weaviate_host}:{weaviate_port}",
                'WEAVIATE_HOST': weaviate_host,
                'WEAVIATE_PORT': weaviate_port,
                'WEAVIATE_SCHEME': weaviate_scheme,
                'WEAVIATE_GRPC_PORT': '50052',  # Your actual gRPC port
                
                # Alternative variable names
                'WEAVIATE__HOST': weaviate_host,
                'WEAVIATE__PORT': weaviate_port,
                'WEAVIATE__SCHEME': weaviate_scheme,
                'WEAVIATE__GRPC_PORT': '50052',
                
                # HuggingFace token if available
                'HUGGINGFACE_HUB_TOKEN': hf_token,
                'HF_TOKEN': hf_token,
            }
            
            # Set only non-empty values
            for key, value in essential_env_vars.items():
                if value:  
                    os.environ[key] = str(value)
                    self.logger.debug(f"Set env var: {key}={value}")
            
            # Step 4: Import using absolute file path
            rag_pipeline_file = r"C:\db\v2\rag_pipeline\Rag_V2\pipeline\rag_pipeline.py"
            
            if not os.path.exists(rag_pipeline_file):
                raise FileNotFoundError(f"RAG pipeline file not found: {rag_pipeline_file}")
            
            # Add the parent directory to sys.path
            rag_root = r"C:\db\v2\rag_pipeline\Rag_V2"
            if rag_root not in sys.path:
                sys.path.insert(0, rag_root)
                self.logger.info(f"Added to Python path: {rag_root}")
            
            # Step 5: Import the module using importlib
            self.logger.info("Loading RAG pipeline module...")
            spec = importlib.util.spec_from_file_location("rag_pipeline", rag_pipeline_file)
            rag_module = importlib.util.module_from_spec(spec)
            
            # Execute the module
            spec.loader.exec_module(rag_module)
            
            # Get the RAGPipeline class
            self.RAGPipeline = getattr(rag_module, 'RAGPipeline')
            self.logger.info("RAGPipeline class loaded successfully")
            
            # Step 6: Initialize the pipeline
            self.logger.info("Initializing RAG pipeline instance...")
            self.pipeline = self.RAGPipeline()
            
            # Initialize all components
            success = self.pipeline.initialize()
            
            if success:
                self.is_initialized = True
                self.logger.info("RAG Pipeline initialized successfully!")
                return True
            else:
                self.logger.error("RAG Pipeline initialization failed")
                return False
                
        except Exception as e:
            self.logger.error(f"Failed to initialize RAG pipeline: {str(e)}")
            self.logger.exception("Full error traceback:")
            
            # Restore original environment on failure
            self._restore_environment()
            return False
    
    def _restore_environment(self):
        """Restore original environment variables"""
        try:
            # Clear current environment
            os.environ.clear()
            # Restore original
            os.environ.update(self.original_env)
            self.logger.debug("Environment variables restored")
        except Exception as e:
            self.logger.warning(f"Failed to restore environment: {e}")
    
    async def query(self, user_query: str, conversation_history: List[Dict] = None) -> Dict[str, Any]:
        """Process a query through the RAG pipeline"""
        if not self.is_initialized or not self.pipeline:
            return {
                "success": False,
                "error": "RAG pipeline not initialized",
                "response": "I'm sorry, the system is not ready yet. Please try again in a moment.",
                "sources": [],
                "metadata": {}
            }
        
        try:
            self.logger.info(f"Processing query: {user_query[:100]}...")
            
            # Process through your RAG pipeline
            rag_response = self.pipeline.query(
                query=user_query,
                conversation_history=conversation_history or [],
                top_k=5,
                use_cache=True
            )
            
            # Format response for the API
            formatted_response = {
                "success": True,
                "response": rag_response.response,
                "sources": self._format_sources(rag_response.sources),
                "metadata": {
                    "total_time_ms": getattr(rag_response, 'total_time_ms', 0),
                    "active_filters": getattr(rag_response, 'active_filters', {}),
                    "filter_summary": getattr(rag_response, 'filter_summary', ''),
                    "total_candidates": getattr(rag_response, 'total_candidates', 0),
                    "final_results": getattr(rag_response, 'final_results', 0)
                }
            }
            
            self.logger.info("Query processed successfully")
            return formatted_response
            
        except Exception as e:
            self.logger.error(f"Query processing failed: {str(e)}")
            self.logger.exception("Full error traceback:")
            
            return {
                "success": False,
                "error": str(e),
                "response": "I encountered an error processing your question. Please try rephrasing or try again.",
                "sources": [],
                "metadata": {}
            }
    
    def _format_sources(self, sources):
        """Format sources for API response"""
        formatted_sources = []
        
        for i, source in enumerate(sources[:5]):
            if hasattr(source, '__dict__'):
                source_dict = source.__dict__
            elif isinstance(source, dict):
                source_dict = source
            else:
                continue
            
            formatted_source = {
                "statement": source_dict.get("statement", ""),
                "summary": source_dict.get("summary", ""),
                "source": source_dict.get("source", ""),
                "title": source_dict.get("title", ""),
                "url": source_dict.get("url", ""),
                "politician": source_dict.get("politician", ""),
                "sentiment": source_dict.get("sentiment", ""),
                "themes": source_dict.get("themes", source_dict.get("theme", [])),
                "score": source_dict.get("score", 0.0),
                "citation_number": i + 1
            }
            formatted_sources.append(formatted_source)
        
        return formatted_sources
    
    async def get_status(self) -> Dict[str, Any]:
        """Get system status and health information"""
        try:
            if not self.is_initialized or not self.pipeline:
                return {
                    "status": "not_initialized",
                    "message": "RAG pipeline not initialized",
                    "components": {}
                }
            
            # Try to get status from pipeline
            try:
                pipeline_status = self.pipeline.get_status()
                return {
                    "status": "healthy" if pipeline_status.get("initialized", False) else "unhealthy",
                    "message": "RAG pipeline is running normally",
                    "components": pipeline_status.get("components", {}),
                    "settings": pipeline_status.get("settings", {})
                }
            except AttributeError:
                return {
                    "status": "healthy",
                    "message": "RAG pipeline is running",
                    "components": {"pipeline": "initialized"}
                }
            
        except Exception as e:
            self.logger.error(f"Status check failed: {str(e)}")
            return {
                "status": "error",
                "message": f"Status check failed: {str(e)}",
                "components": {}
            }
    
    async def reset_conversation(self) -> Dict[str, Any]:
        """Reset conversation history"""
        try:
            if self.pipeline and hasattr(self.pipeline, 'reset_conversation'):
                self.pipeline.reset_conversation()
                return {"success": True, "message": "Conversation reset successfully"}
            else:
                return {"success": True, "message": "Pipeline ready"}
                
        except Exception as e:
            self.logger.error(f"Conversation reset failed: {str(e)}")
            return {"success": False, "message": f"Reset failed: {str(e)}"}
    
    async def clear_cache(self) -> Dict[str, Any]:
        """Clear system caches"""
        try:
            if self.pipeline and hasattr(self.pipeline, 'clear_caches'):
                self.pipeline.clear_caches()
                return {"success": True, "message": "Caches cleared successfully"}
            else:
                return {"success": True, "message": "Pipeline ready"}
                
        except Exception as e:
            self.logger.error(f"Cache clearing failed: {str(e)}")
            return {"success": False, "message": f"Cache clear failed: {str(e)}"}
    
    def __del__(self):
        """Cleanup on destruction"""
        try:
            if self.pipeline and hasattr(self.pipeline, 'close'):
                self.pipeline.close()
            # Restore environment
            self._restore_environment()
        except Exception:
            pass


# Global instance
rag_wrapper = RAGPipelineWrapper()