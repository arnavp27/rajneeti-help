/**
 * API Client for Rajneeti.help RAG Backend
 * Handles all communication between the frontend and RAG pipeline
 */

// Configuration
const API_CONFIG = {
  // Local development
  LOCAL_URL: 'http://localhost:8000',
  
  // Production (updated with your actual ngrok URL)
  PRODUCTION_URL: process.env.NEXT_PUBLIC_API_URL || 'https://9bd88f54a938.ngrok-free.app',
  
  // Request timeout
  TIMEOUT: 30000, // 30 seconds for RAG processing
  
  // Retry configuration
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY: 1000, // 1 second
}

// Get the base URL based on environment
const getBaseUrl = () => {
  if (typeof window === 'undefined') {
    // Server-side rendering
    return API_CONFIG.LOCAL_URL
  }
  
  // Client-side
  if (window.location.hostname === 'localhost') {
    return API_CONFIG.LOCAL_URL
  }
  
  return API_CONFIG.PRODUCTION_URL
}

/**
 * API Client Class
 */
class RAGApiClient {
  constructor() {
    this.baseUrl = getBaseUrl()
    this.conversationHistory = []
  }

  /**
   * Make HTTP request with error handling and retries
   */
  async makeRequest(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`
    
    const defaultOptions = {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true', // Skip ngrok browser warning
        'Accept': 'application/json',
      },
      timeout: API_CONFIG.TIMEOUT,
      ...options,
    }

    // Merge headers properly
    if (options.headers) {
      defaultOptions.headers = {
        ...defaultOptions.headers,
        ...options.headers,
      }
    }

    for (let attempt = 1; attempt <= API_CONFIG.RETRY_ATTEMPTS; attempt++) {
      try {
        console.log(`API Request (attempt ${attempt}): ${options.method || 'GET'} ${url}`)
        
        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT)
        
        const response = await fetch(url, {
          ...defaultOptions,
          signal: controller.signal,
        })
        
        clearTimeout(timeoutId)
        
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`)
        }
        
        const data = await response.json()
        console.log(`API Response: ${response.status}`, data)
        
        return data
        
      } catch (error) {
        console.error(`API Request failed (attempt ${attempt}):`, error)
        
        // If it's the last attempt, throw the error
        if (attempt === API_CONFIG.RETRY_ATTEMPTS) {
          throw error
        }
        
        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, API_CONFIG.RETRY_DELAY * attempt))
      }
    }
  }

  /**
   * Check if the API server is healthy and ready
   */
  async checkHealth() {
    try {
      const response = await this.makeRequest('/health')
      return {
        isHealthy: response.status === 'healthy',
        status: response.status,
        message: response.message,
        components: response.components || {},
      }
    } catch (error) {
      console.error('Health check failed:', error)
      return {
        isHealthy: false,
        status: 'error',
        message: 'Cannot connect to server',
        components: {},
      }
    }
  }

  /**
   * Send a chat message to the RAG pipeline
   */
  async sendMessage(message, options = {}) {
    try {
      // Validate input
      if (!message || typeof message !== 'string' || !message.trim()) {
        throw new Error('Message cannot be empty')
      }

      const requestBody = {
        message: message.trim(),
        conversation_history: this.conversationHistory,
        options: {
          include_sources: true,
          max_sources: 5,
          ...options,
        }
      }

      const response = await this.makeRequest('/chat', {
        method: 'POST',
        body: JSON.stringify(requestBody),
      })

      // Update conversation history if successful
      if (response.success) {
        this.conversationHistory.push({
          query: message,
          response: response.response,
          timestamp: response.timestamp,
        })

        // Keep only last 5 turns to manage memory
        if (this.conversationHistory.length > 5) {
          this.conversationHistory = this.conversationHistory.slice(-5)
        }
      }

      return response

    } catch (error) {
      console.error('Send message failed:', error)
      
      // Return user-friendly error response
      return {
        success: false,
        response: this.getErrorMessage(error),
        sources: [],
        metadata: {},
        timestamp: new Date().toISOString(),
        error: error.message,
      }
    }
  }

  /**
   * Reset conversation history
   */
  async resetConversation() {
    try {
      const response = await this.makeRequest('/reset', {
        method: 'POST',
      })

      if (response.success) {
        this.conversationHistory = []
      }

      return response

    } catch (error) {
      console.error('Reset conversation failed:', error)
      return {
        success: false,
        message: 'Failed to reset conversation',
      }
    }
  }

  /**
   * Get detailed system status
   */
  async getStatus() {
    try {
      return await this.makeRequest('/status')
    } catch (error) {
      console.error('Get status failed:', error)
      return {
        status: 'error',
        message: 'Cannot get system status',
      }
    }
  }

  /**
   * Clear system caches
   */
  async clearCache() {
    try {
      return await this.makeRequest('/clear-cache', {
        method: 'POST',
      })
    } catch (error) {
      console.error('Clear cache failed:', error)
      return {
        success: false,
        message: 'Failed to clear cache',
      }
    }
  }

  /**
   * Get user-friendly error message
   */
  getErrorMessage(error) {
    if (error.name === 'AbortError') {
      return "The request took too long. Please try a shorter question or try again."
    }
    
    if (error.message.includes('fetch')) {
      return "Cannot connect to the server. Please check your internet connection and try again."
    }
    
    if (error.message.includes('HTTP 503')) {
      return "The system is currently initializing. Please wait a moment and try again."
    }
    
    if (error.message.includes('HTTP 500')) {
      return "There was a server error. Please try again or contact support."
    }
    
    return "Something went wrong. Please try again or rephrase your question."
  }

  /**
   * Get conversation history
   */
  getConversationHistory() {
    return [...this.conversationHistory]
  }

  /**
   * Clear local conversation history
   */
  clearLocalHistory() {
    this.conversationHistory = []
  }

  /**
   * Update API base URL (useful for switching environments)
   */
  updateBaseUrl(newUrl) {
    this.baseUrl = newUrl
    console.log(`API base URL updated to: ${newUrl}`)
  }
}

// Export singleton instance
const apiClient = new RAGApiClient()

// Export individual functions for easier use
export const sendMessage = (message, options) => apiClient.sendMessage(message, options)
export const checkHealth = () => apiClient.checkHealth()
export const resetConversation = () => apiClient.resetConversation()
export const getStatus = () => apiClient.getStatus()
export const clearCache = () => apiClient.clearCache()
export const getConversationHistory = () => apiClient.getConversationHistory()
export const clearLocalHistory = () => apiClient.clearLocalHistory()
export const updateBaseUrl = (url) => apiClient.updateBaseUrl(url)

// Export the client class and instance
export { RAGApiClient }
export default apiClient

// Helper function to format sources for display
export const formatSources = (sources) => {
  if (!sources || !Array.isArray(sources)) {
    return []
  }

  return sources.map((source, index) => ({
    id: index + 1,
    title: source.title || 'Political Statement',
    content: source.statement || source.summary || 'No content available',
    summary: source.summary || '',
    source: source.source || 'Unknown Source',
    url: source.url || '#',
    politician: source.politician || 'Unknown',
    sentiment: source.sentiment || 'Neutral',
    themes: Array.isArray(source.themes) ? source.themes : [],
    score: source.score || 0,
    citationNumber: source.citation_number || index + 1,
  }))
}

// Helper function to check if API is available
export const isApiAvailable = async () => {
  try {
    const health = await checkHealth()
    return health.isHealthy
  } catch (error) {
    return false
  }
}