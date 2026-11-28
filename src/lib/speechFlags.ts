/** Sinaliza a existência de chaves de IA sem importar as bibliotecas pesadas de áudio/vídeo. */
export function hasSpeechConfig() {
  return {
    ai: !!(process.env.ANTHROPIC_API_KEY || process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
    tts: !!(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
    transcribe: !!(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
  };
}
