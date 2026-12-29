# Technical Decisions – ARIA AI Voice Agent

## 1. Project Overview

ARIA is an AI-powered voice-based customer support
application designed for Aura Skincare.

The objective is to provide customers with a natural
conversational experience while performing real backend
operations such as order tracking and cancellation.

## 2. Technology Stack

### Frontend – React and Vite

React was selected to build a component-based user
interface that separates customer interaction, order
management, settings and call history.

Vite provides a lightweight development environment
and production build process.

### Backend – Python and Flask

Flask was selected because it provides a lightweight
REST API and integrates well with Python-based
database operations and AI services.

The backend handles:

- LiveKit access token generation
- Order management
- Settings management
- Call history retrieval
- Communication with PostgreSQL

### Database – PostgreSQL and Neon

PostgreSQL was selected to store structured and
persistent application data.

Neon provides cloud-hosted PostgreSQL, allowing the
deployed application to access shared data.

The database stores:

- Mock customer orders
- Order status
- Application settings
- Call history

## 3. Real-Time Voice Architecture

LiveKit was selected to manage real-time audio
communication between the customer and the AI agent.

The application separates the following components:

- React frontend
- Flask REST API
- LiveKit voice agent
- PostgreSQL database

This separation allows each component to be deployed
and maintained independently.

## 4. AI and Voice Pipeline

The voice agent uses a modular pipeline:

- Deepgram for speech-to-text
- OpenAI GPT-4.1 mini for conversational intelligence
- Cartesia Sonic-3 for text-to-speech
- Silero for voice activity detection
- LiveKit for real-time communication

This approach allows individual components to be
changed without redesigning the entire application.

## 5. Tool-Based Order Operations

Instead of relying on the language model to invent
order information, ARIA uses backend functions to
retrieve and update actual database records.

The implemented operations include:

- Order tracking
- Order cancellation
- Order verification using order ID and phone digits

This approach improves reliability because the
database remains the source of truth.

## 6. Order Cancellation Verification

Before performing an order cancellation, the agent
requests identifying order information and verification
digits.

This reduces the possibility of modifying an
unintended order.

For production use, stronger authentication and
authorization would be required.

## 7. Customer Experience

The interface was designed to provide a simple
customer support experience without requiring the
evaluator to install software.

Features include:

- Voice-based customer support
- Order management interface
- Voice preferences
- Call history
- Configurable assistant settings

The application is accessible through a web browser.

## 8. Voice Personalization

The application includes configuration support for
multiple voice preferences and assistant behavior.

Currently, the primary voice is configured and
tested. The second voice configuration is prepared
but has not yet been fully configured or tested.

This distinction is important because implemented
configuration support does not imply that every
voice option has been validated.

## 9. Responsible Conversation Handling

The agent includes instructions to maintain
professional and respectful conversations.

It is designed to:

- Avoid responding with abusive language
- Provide respectful warnings when necessary
- Handle customer frustration professionally
- End persistently abusive interactions politely

## 10. Deployment Decisions

The application uses the following deployment
services:

| Component | Platform |
| --- | --- |
| Frontend | Vercel |
| REST API | Render |
| Voice agent | LiveKit Cloud |
| Database | Neon PostgreSQL |
| Source control | GitHub |

Cloud deployment was selected so the application
can be evaluated remotely without local setup.

Environment variables are used to configure
service credentials instead of committing secrets
to the repository.

## 11. Limitations

The application is a functional assessment prototype,
not a production-ready customer support system.

Known limitations include:

- Dependence on external AI and voice services
- Possible cold-start delays on free hosting
- Service usage and rate limits
- Second voice not fully validated
- Mock customer and order data
- Production-grade authentication and authorization
  would require additional implementation

## 12. Future Improvements

Potential improvements include:

- Fully configuring and testing additional voices
- Stronger customer authentication
- Role-based dashboard access
- Improved call analytics
- Expanded customer support operations
- Automated testing
- Monitoring and error reporting
- Optimized AI usage and response latency

## 13. Conclusion

The architecture prioritizes a working end-to-end
voice support experience with real database-backed
operations, modular services and remote accessibility.

The project demonstrates the integration of frontend
development, backend APIs, relational databases,
AI services and cloud deployment.