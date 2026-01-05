const axios = require('axios');

const API_BASE = process.env.OPENAI_API_BASE || 'http://192.168.110.1:1234/v1';
const API_KEY = process.env.OPENAI_API_KEY || '';
const MODEL = process.env.OPENAI_MODEL || 'mistral-7b-instruct-v0.2';

async function llmCompletion(prompt, options = {}) {
  try {
    const response = await axios.post(
      `${API_BASE}/completions`,
      {
        model: MODEL,
        prompt,
        max_tokens: options.max_tokens || 256,
        temperature: options.temperature || 0.7,
        ...options
      },
      {
        headers: {
          'Content-Type': 'application/json',
          ...(API_KEY ? { 'Authorization': `Bearer ${API_KEY}` } : {})
        }
      }
    );
    return response.data.choices?.[0]?.text || '';
  } catch (error) {
    console.error('LLM completion error:', error.message);
    return '';
  }
}

module.exports = { llmCompletion };
