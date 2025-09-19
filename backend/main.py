"""
FastAPI Server for Rajneeti.help RAG Pipeline
Provides REST API endpoints for the political statements RAG system
"""

import os
import logging
from datetime import datetime
from typing import Dict, List, Any, Optional
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from dotenv import load_dotenv
import uvicorn

# Load environment variables
load_dotenv()

# Import our RAG wrapper
from rag_wrapper import rag_wrapper

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler("rag_api.log")
    ]
)
logger = logging.getLogger(__name__)

# Pydantic models for API requests/responses
class ChatRequest(BaseModel):
    message: str
    conversation_history: Optional[List[Dict[str, Any]]] = []
    options: Optional[Dict[str, Any]] = {}

class ChatResponse(BaseModel):
    success: bool
    response: str
    sources: List[Dict[str, Any]]
    metadata: Dict[str, Any]
    timestamp: str
    error: Optional[str] = None

class HealthResponse(BaseModel):
    status: str
    message: str
    timestamp: str
    components: Dict[str, Any]
    version: str = "1.0.0"

# Initialize FastAPI app
app = FastAPI(
    title="Rajneeti.help RAG API",
    description="Smart Political Insights API - Get informed answers about Indian politics and policy",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS configuration - Allow requests from your frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",  # Next.js dev server
        "https://*.vercel.app",   # Vercel deployments
        "https://rajneeti.help",  # Your custom domain
        "https://*.rajneeti.help" # Subdomains
        "https://*.ngrok-free.app", # Add ngrok domains
        "https://9bd88f54a938.ngrok-free.app", # Your specific ngrok URL
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# Global state
startup_completed = False
startup_error = None

@app.on_event("startup")
async def startup_event():
    """Initialize the RAG pipeline on server startup"""
    global startup_completed, startup_error
    
    logger.info("Starting Rajneeti.help RAG API Server...")
    logger.info(f"Environment: {os.getenv('ENVIRONMENT', 'development')}")
    
    try:
        # Initialize the RAG pipeline
        success = await rag_wrapper.initialize()
        
        if success:
            startup_completed = True
            logger.info("RAG Pipeline initialized successfully!")
            logger.info("API Server is ready to serve political insights!")
        else:
            startup_error = "RAG pipeline initialization failed"
            logger.error(f"Startup failed: {startup_error}")
            
    except Exception as e:
        startup_error = f"Startup error: {str(e)}"
        logger.error(f"Startup failed: {startup_error}")
        logger.exception("Full startup error:")

@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on server shutdown"""
    logger.info("Shutting down RAG API Server...")

# API Endpoints

@app.get("/", response_model=Dict[str, str])
async def root():
    """Root endpoint with API information"""
    return {
        "message": "Rajneeti.help RAG API",
        "description": "Smart Political Insights, Powered by AI",
        "version": "1.0.0",
        "status": "running",
        "docs": "/docs",
        "health": "/health"
    }

@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint"""
    try:
        if not startup_completed:
            if startup_error:
                return HealthResponse(
                    status="error",
                    message=f"Startup failed: {startup_error}",
                    timestamp=datetime.now().isoformat(),
                    components={}
                )
            else:
                return HealthResponse(
                    status="starting",
                    message="System is still initializing...",
                    timestamp=datetime.now().isoformat(),
                    components={}
                )
        
        # Get detailed status from RAG pipeline
        status_info = await rag_wrapper.get_status()
        
        return HealthResponse(
            status=status_info.get("status", "unknown"),
            message=status_info.get("message", "Status unknown"),
            timestamp=datetime.now().isoformat(),
            components=status_info.get("components", {})
        )
        
    except Exception as e:
        logger.error(f"Health check failed: {str(e)}")
        return HealthResponse(
            status="error",
            message=f"Health check failed: {str(e)}",
            timestamp=datetime.now().isoformat(),
            components={}
        )

@app.post("/chat", response_model=ChatResponse)
async def chat_endpoint(request: ChatRequest):
    """
    Main chat endpoint - process user queries through RAG pipeline
    """
    try:
        # Check if system is ready
        if not startup_completed:
            error_msg = startup_error or "System is still initializing"
            return ChatResponse(
                success=False,
                response="I'm still starting up. Please try again in a moment.",
                sources=[],
                metadata={},
                timestamp=datetime.now().isoformat(),
                error=error_msg
            )
        
        # Validate request
        if not request.message or not request.message.strip():
            return ChatResponse(
                success=False,
                response="Please provide a valid question.",
                sources=[],
                metadata={},
                timestamp=datetime.now().isoformat(),
                error="Empty message"
            )
        
        logger.info(f"Processing chat request: {request.message[:100]}...")
        
        # Process through RAG pipeline
        result = await rag_wrapper.query(
            user_query=request.message.strip(),
            conversation_history=request.conversation_history
        )
        
        # Return formatted response
        return ChatResponse(
            success=result["success"],
            response=result["response"],
            sources=result["sources"],
            metadata=result["metadata"],
            timestamp=datetime.now().isoformat(),
            error=result.get("error")
        )
        
    except Exception as e:
        logger.error(f"Chat endpoint error: {str(e)}")
        logger.exception("Full chat error:")
        
        return ChatResponse(
            success=False,
            response="I encountered an error processing your question. Please try again.",
            sources=[],
            metadata={},
            timestamp=datetime.now().isoformat(),
            error=str(e)
        )

@app.post("/reset")
async def reset_conversation():
    """Reset conversation history"""
    try:
        result = await rag_wrapper.reset_conversation()
        return result
    except Exception as e:
        logger.error(f"Reset conversation error: {str(e)}")
        return {"success": False, "message": f"Reset failed: {str(e)}"}

@app.post("/clear-cache")
async def clear_cache():
    """Clear system caches"""
    try:
        result = await rag_wrapper.clear_cache()
        return result
    except Exception as e:
        logger.error(f"Clear cache error: {str(e)}")
        return {"success": False, "message": f"Cache clear failed: {str(e)}"}

@app.get("/status")
async def detailed_status():
    """Get detailed system status"""
    try:
        status = await rag_wrapper.get_status()
        return {
            **status,
            "startup_completed": startup_completed,
            "startup_error": startup_error,
            "timestamp": datetime.now().isoformat()
        }
    except Exception as e:
        logger.error(f"Status endpoint error: {str(e)}")
        return {
            "status": "error",
            "message": f"Status check failed: {str(e)}",
            "timestamp": datetime.now().isoformat()
        }

# Error handlers
@app.exception_handler(404)
async def not_found_handler(request, exc):
    return JSONResponse(
        status_code=404,
        content={
            "error": "Endpoint not found",
            "message": "Check /docs for available endpoints",
            "available_endpoints": ["/", "/health", "/chat", "/reset", "/clear-cache", "/status"]
        }
    )

@app.exception_handler(500)
async def internal_server_error_handler(request, exc):
    logger.error(f"Internal server error: {str(exc)}")
    return JSONResponse(
        status_code=500,
        content={
            "error": "Internal server error",
            "message": "Something went wrong. Please try again later."
        }
    )

# Run server
if __name__ == "__main__":
    port = int(os.getenv("PORT", 8000))
    host = os.getenv("HOST", "0.0.0.0")
    reload = os.getenv("RELOAD", "true").lower() == "true"
    
    logger.info(f"Starting server on {host}:{port}")
    logger.info(f"API Documentation: http://{host}:{port}/docs")
    
    uvicorn.run(
        "main:app",
        host=host,
        port=port,
        reload=reload,
        log_level="info"
    )