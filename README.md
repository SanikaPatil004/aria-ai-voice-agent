# ARIA - AI Voice Customer Support Agent

ARIA is a real-time AI voice customer support application developed for the Datastraw internship assessment. It simulates a customer care assistant for Aura Skincare, allowing customers to communicate naturally through voice and access order-related information.

## Live Application

- Live Demo: https://aria-ai-voice-agent-nu.vercel.app/
- GitHub Repository: https://github.com/SanikaPatil004/aria-ai-voice-agent
- Backend API: https://aria-ai-voice-agent-mq2f.onrender.com

## Features

- Real-time voice conversations
- Speech-to-text and text-to-speech
- Natural-language customer support
- Order tracking
- Customer verification using order ID and phone digits
- Order cancellation
- Persistent order status in PostgreSQL
- Configurable voice preferences
- Call history
- Customer care dashboard
- Responsive React interface
- Cloud deployment

## Technology Stack

### Frontend
- React.js
- Vite
- JavaScript
- CSS
- LiveKit Client

### Backend
- Python
- Flask
- REST API
- LiveKit Agents
- OpenAI GPT-4.1 Mini
- Deepgram speech-to-text
- Cartesia Sonic-3 text-to-speech
- Silero voice activity detection

### Database
- PostgreSQL
- Neon Cloud

### Deployment
- Vercel – Frontend
- Render – Flask backend
- LiveKit Cloud – Voice agent
- Neon – PostgreSQL database

## Architecture

```text
Customer Browser
       |
       v
React Frontend (Vercel)
       |
       +----> Flask REST API (Render)
       |               |
       |               v
       |        PostgreSQL (Neon)
       |
       +----> LiveKit Cloud
                      |
                      v
                ARIA Voice Agent
                      |
          Speech-to-text / LLM / Text-to-speech
                      |
                      v
              Database Tools



## Known Limitations and Incomplete Features

- The primary AI voice is configured and tested.
- Support for a second voice configuration has been
  implemented, but the second voice is not fully
  configured or tested.
- The application uses mock customer and order data
  for demonstration purposes.
- Production-grade authentication and authorization
  are not implemented.
- Cloud hosting may experience initial startup delays
  on free-tier services.
- AI and voice services are subject to provider
  usage limits.