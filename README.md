# AI Text Generation Studio

An Express.js web application that generates text with the **Gemini** or **OpenAI** API. API keys stay on the server. The frontend only calls our own `/api/generate` endpoint.

**Developed by Palak Sharma**

## Features
- Dashboard with a large prompt box and a character counter
- Five output types: Summarization, Creative Ideas, Short Description, Blog Writing, Professional Email
- Generate, Copy and Clear buttons
- Loading indicator, success and error messages
- Server-side validation of prompt length and output type
- Choice of provider (Gemini or OpenAI) through `.env`
- **DEMO MODE** when no API key is set, with clearly labelled sample text
- Responsive design for desktop and mobile

## Technologies
HTML, CSS, JavaScript, Node.js, Express.js, Gemini API or OpenAI API, dotenv, fetch.

## Folder Structure