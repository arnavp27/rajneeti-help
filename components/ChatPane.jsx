"use client"
import { useState, useRef, useEffect } from "react"
import { Send, Loader2, AlertCircle, RefreshCw, Sparkles } from "lucide-react"
import GhostIconButton from "./GhostIconButton"
import { sendMessage, checkHealth, resetConversation, formatSources } from "../lib/api"

export default function ChatPane() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [isApiHealthy, setIsApiHealthy] = useState(false)
  const [apiStatus, setApiStatus] = useState("checking")
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  // Check API health on component mount
  useEffect(() => {
    checkApiHealth()
  }, [])

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  const checkApiHealth = async () => {
    try {
      const health = await checkHealth()
      setIsApiHealthy(health.isHealthy)
      setApiStatus(health.status)
    } catch (error) {
      setIsApiHealthy(false)
      setApiStatus("error")
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!input.trim() || isLoading || !isApiHealthy) return

    const userMessage = input.trim()
    setInput("")
    setIsLoading(true)

    // Add user message to chat
    const newUserMessage = {
      id: Date.now(),
      content: userMessage,
      role: "user",
      timestamp: new Date().toISOString(),
    }
    setMessages(prev => [...prev, newUserMessage])

    try {
      // Send message to RAG API
      const response = await sendMessage(userMessage)

      // Add assistant response to chat
      const assistantMessage = {
        id: Date.now() + 1,
        content: response.response,
        role: "assistant",
        timestamp: response.timestamp,
        sources: formatSources(response.sources),
        metadata: response.metadata,
        success: response.success,
        error: response.error,
      }

      setMessages(prev => [...prev, assistantMessage])

    } catch (error) {
      console.error("Chat error:", error)
      
      // Add error message
      const errorMessage = {
        id: Date.now() + 1,
        content: "I'm having trouble connecting to the server. Please try again.",
        role: "assistant",
        timestamp: new Date().toISOString(),
        sources: [],
        success: false,
        error: error.message,
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleReset = async () => {
    try {
      await resetConversation()
      setMessages([])
    } catch (error) {
      console.error("Reset error:", error)
    }
  }

  const renderMessage = (message) => {
    if (message.role === "user") {
      return (
        <div key={message.id} className="flex justify-end mb-4">
          <div className="max-w-[80%] bg-blue-600 text-white rounded-2xl px-4 py-2">
            <p className="text-sm leading-relaxed">{message.content}</p>
          </div>
        </div>
      )
    }

    return (
      <div key={message.id} className="flex justify-start mb-6">
        <div className="max-w-[85%]">
          <div className="bg-zinc-100 dark:bg-zinc-800 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="h-4 w-4 text-blue-600" />
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Rajneeti.help
              </span>
              {message.metadata?.total_time_ms && (
                <span className="text-xs text-zinc-400">
                  • {Math.round(message.metadata.total_time_ms)}ms
                </span>
              )}
            </div>
            
            {!message.success && message.error ? (
              <div className="flex items-center gap-2 text-red-600 text-sm">
                <AlertCircle className="h-4 w-4" />
                <span>Error: {message.error}</span>
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                {message.content}
              </p>
            )}

            {/* Display active filters if any */}
            {message.metadata?.filter_summary && (
              <div className="mt-2 p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <p className="text-xs text-blue-700 dark:text-blue-300">
                  {message.metadata.filter_summary}
                </p>
              </div>
            )}

            {/* Display sources */}
            {message.sources && message.sources.length > 0 && (
              <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-700">
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
                  Sources ({message.sources.length})
                </p>
                <div className="space-y-2">
                  {message.sources.slice(0, 3).map((source) => (
                    <div
                      key={source.id}
                      className="p-2 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          [{source.citationNumber}] {source.source}
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          source.sentiment === 'Positive' ? 'bg-green-100 text-green-700' :
                          source.sentiment === 'Negative' ? 'bg-red-100 text-red-700' :
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {source.sentiment}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2">
                        {source.summary || source.content}
                      </p>
                      {source.themes && source.themes.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {source.themes.slice(0, 2).map((theme) => (
                            <span
                              key={theme}
                              className="text-xs px-1 py-0.5 bg-zinc-100 dark:bg-zinc-800 rounded text-zinc-600 dark:text-zinc-400"
                            >
                              {theme}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* API Status Bar */}
      {!isApiHealthy && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border-b border-yellow-200 dark:border-yellow-800 px-4 py-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-yellow-600" />
              <span className="text-sm text-yellow-800 dark:text-yellow-200">
                {apiStatus === "starting" 
                  ? "System is initializing..." 
                  : "Cannot connect to server"}
              </span>
            </div>
            <button
              onClick={checkApiHealth}
              className="text-yellow-600 hover:text-yellow-800 p-1"
              title="Check connection"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center space-y-4">
            <div className="w-16 h-16 bg-gradient-to-br from-blue-600 to-blue-800 rounded-2xl flex items-center justify-center">
              <Sparkles className="w-8 h-8 text-white" />
            </div>
            
            <div className="space-y-2">
              <h3 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
                Smart Political Insights, Powered by AI
              </h3>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md">
                Get informed answers about Indian politics and policy. Ask me about political statements, 
                policy positions, or recent developments.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-2xl w-full">
              {[
                "What are the latest infrastructure developments?",
                "Show me positive statements about economic policy",
                "What has been said about social welfare programs?",
                "Find statements about governance and administration"
              ].map((suggestion, index) => (
                <button
                  key={index}
                  onClick={() => setInput(suggestion)}
                  className="p-3 text-left bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 rounded-xl border border-zinc-200 dark:border-zinc-700 transition-colors"
                  disabled={!isApiHealthy}
                >
                  <p className="text-sm text-zinc-700 dark:text-zinc-300">{suggestion}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map(renderMessage)}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input Form */}
      <div className="border-t border-zinc-200 dark:border-zinc-700 p-4">
        <form onSubmit={handleSubmit} className="flex items-end gap-3">
          <div className="flex-1 relative">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  handleSubmit(e)
                }
              }}
              placeholder={
                isApiHealthy 
                  ? "Ask me anything about Indian politics!" 
                  : "Connecting to server..."
              }
              className="w-full resize-none rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-3 pr-12 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:opacity-50"
              rows={1}
              style={{ minHeight: "44px", maxHeight: "120px" }}
              disabled={!isApiHealthy || isLoading}
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {messages.length > 0 && (
                <GhostIconButton 
                  onClick={handleReset}
                  label="Reset conversation"
                  disabled={isLoading}
                  className="h-8 w-8"
                >
                  <RefreshCw className="h-4 w-4" />
                </GhostIconButton>
              )}
              <button
                type="submit"
                disabled={!input.trim() || isLoading || !isApiHealthy}
                className="h-8 w-8 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 flex items-center justify-center transition-colors"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </form>

        <div className="flex items-center justify-between mt-2 text-xs text-zinc-500">
          <span>Press Enter to send, Shift+Enter for new line</span>
          {isApiHealthy && (
            <span className="flex items-center gap-1">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
              Connected
            </span>
          )}
        </div>
      </div>
    </div>
  )
}