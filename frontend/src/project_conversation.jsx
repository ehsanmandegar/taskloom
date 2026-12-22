import Skeleton from './skeleton.jsx';
import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Send, Loader2, ChevronRight } from 'lucide-react';
import { t } from './i18n';
import { authHeaders } from './auth.js';

const API = import.meta.env.VITE_API_URL || '';

/**
 * Conversational interface for project requirements gathering
 */
export default function ProjectConversation({ sessionId, onSpecificationComplete, language = 'en' }) {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [specification, setSpecification] = useState(null);
  const [conversationState, setConversationState] = useState('gathering_requirements');
  const messagesEndRef = useRef(null);
  
  const isRTL = language === 'fa';
  
  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);
  
  // Load conversation on mount
  const [pending, setPending] = useState(Boolean(sessionId));
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let active = true;
    setPending(Boolean(sessionId));
    setLoadError('');
    if (sessionId) loadConversation(() => active);
    return () => { active = false; };
  }, [sessionId]);
  
  const loadConversation = async (active) => {
    try {
      const response = await fetch(`${API}/api/project-creation/conversations/${sessionId}`, { headers: authHeaders() });
      if (!response.ok) throw new Error(t('conversation_load_failed'));
      
      const data = await response.json();
      if (!active()) return;
      setMessages(data.messages || []);
      setSpecification(data.specification);
      setConversationState(data.state);
    } catch (error) {
      if (active()) setLoadError(error.message);
    } finally {
      if (active()) setPending(false);
    }
  };
  
  const sendMessage = async () => {
    if (!inputValue.trim() || isLoading) return;
    
    const userMessage = inputValue.trim();
    setInputValue('');
    setIsLoading(true);
    
    // Add user message immediately to UI
    setMessages(prev => [...prev, {
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    }]);
    
    try {
      const response = await fetch(`${API}/api/project-creation/conversations/${sessionId}/messages`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ message: userMessage })
      });
      
      if (!response.ok) {
        throw new Error(t('conversation_send_failed'));
      }
      
      const data = await response.json();
      setMessages(data.messages || []);
      setSpecification(data.specification);
      setConversationState(data.state);
      
    } catch (error) {
      console.error('Failed to send message:', error);
      // Add error message to UI
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: t('project_conversation_error'),
        timestamp: new Date().toISOString()
      }]);
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };
  
  const canProceed = specification && specification.enabled_stages && specification.enabled_stages.length > 0;
  
  return (
    <div className="project-conversation" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="conversation-header">
        <MessageSquare size={20} />
        <h3>
          {t('project_conversation_title')}
        </h3>
      </div>
      
      <div className="conversation-messages">
        {loadError && <p role="alert">{loadError}</p>}
        {pending ? <Skeleton count={4} /> : messages.filter(msg => msg.role !== 'system').map((msg, index) => (
          <div 
            key={index} 
            className={`message message-${msg.role}`}
            dir="auto"
          >
            <div className="message-avatar">
              {msg.role === 'user' ? '👤' : '🤖'}
            </div>
            <div className="message-content">
              <div className="message-text">{msg.content}</div>
              <div className="message-time">
                {new Date(msg.timestamp).toLocaleTimeString(isRTL ? 'fa-IR-u-nu-latn' : 'en-US', {
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </div>
            </div>
          </div>
        ))}
        
        {isLoading && (
          <div className="message message-assistant">
            <div className="message-avatar">🤖</div>
            <div className="message-content">
              <div className="message-loading">
                <Loader2 size={16} className="spinning" />
                <span>{t('project_conversation_thinking')}</span>
              </div>
            </div>
          </div>
        )}
        
        <div ref={messagesEndRef} />
      </div>
      
      <div className="conversation-input-area">
        <textarea
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder={t('project_conversation_input_placeholder')
          }
          disabled={pending || isLoading}
          rows={2}
          dir="auto"
        />
        <button 
          onClick={sendMessage} 
          disabled={pending || isLoading || !inputValue.trim()}
          className="btn-send"
        >
          {isLoading ? (
            <Loader2 size={20} className="spinning" />
          ) : (
            <Send size={20} />
          )}
        </button>
      </div>
      
      {canProceed && (
        <div className="conversation-proceed">
          <button 
            onClick={() => onSpecificationComplete(specification)}
            className="btn-primary"
          >
            {t('project_conversation_continue_technology')}
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      
      <style jsx>{`
        .project-conversation {
          display: flex;
          flex-direction: column;
          height: 600px;
          max-height: 80vh;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
          background: white;
          overflow: hidden;
        }
        
        .conversation-header {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 16px;
          border-bottom: 1px solid #e5e7eb;
          background: #f9fafb;
        }
        
        .conversation-header h3 {
          margin: 0;
          font-size: 16px;
          font-weight: 600;
        }
        
        .conversation-messages {
          flex: 1;
          overflow-y: auto;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        
        .message {
          display: flex;
          gap: 12px;
          animation: fadeIn 0.3s ease-in;
        }
        
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        
        .message-user {
          flex-direction: row-reverse;
        }
        
        .message-avatar {
          font-size: 24px;
          width: 32px;
          height: 32px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        
        .message-content {
          flex: 1;
          max-width: 70%;
        }
        
        .message-text {
          background: #f3f4f6;
          padding: 12px 16px;
          border-radius: 12px;
          line-height: 1.5;
          white-space: pre-wrap;
          word-wrap: break-word;
        }
        
        .message-user .message-text {
          background: #3b82f6;
          color: white;
        }
        
        .message-time {
          font-size: 11px;
          color: #9ca3af;
          margin-top: 4px;
          padding: 0 4px;
        }
        
        .message-loading {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 16px;
          background: #f3f4f6;
          border-radius: 12px;
          color: #6b7280;
        }
        
        .spinning {
          animation: spin 1s linear infinite;
        }
        
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        
        .conversation-input-area {
          display: flex;
          gap: 8px;
          padding: 16px;
          border-top: 1px solid #e5e7eb;
          background: #f9fafb;
        }
        
        .conversation-input-area textarea {
          flex: 1;
          padding: 12px;
          border: 1px solid #d1d5db;
          border-radius: 8px;
          resize: none;
          font-family: inherit;
          font-size: 14px;
          line-height: 1.5;
        }
        
        .conversation-input-area textarea:focus {
          outline: none;
          border-color: #3b82f6;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
        }
        
        .conversation-input-area textarea:disabled {
          background: #f3f4f6;
          cursor: not-allowed;
        }
        
        .btn-send {
          padding: 12px 16px;
          background: #3b82f6;
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.2s;
        }
        
        .btn-send:hover:not(:disabled) {
          background: #2563eb;
        }
        
        .btn-send:disabled {
          background: #9ca3af;
          cursor: not-allowed;
        }
        
        .conversation-proceed {
          padding: 16px;
          border-top: 1px solid #e5e7eb;
          background: #f0fdf4;
        }
        
        .btn-primary {
          width: 100%;
          padding: 12px 24px;
          background: #10b981;
          color: white;
          border: none;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 500;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          transition: background 0.2s;
        }
        
        .btn-primary:hover {
          background: #059669;
        }
      `}</style>
    </div>
  );
}
