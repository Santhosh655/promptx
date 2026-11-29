/**
 * Cringe Corner One-Liners
 */

const LINES = [
  'Why did the prompt go to therapy? It had too many unresolved tokens. 🥲',
  "I'd tell you a UDP joke, but you might not get it. 📡",
  'My prompts are like my jokes: they need a lot of context to land. 😅',
  'Roses are red, tokens are blue, a vague prompt is sad, and so are you. (Sorry.) 🌹',
  'Be the temperature you wish to see in the model. 🌡️',
  "I'm not saying I'm a genius, but my system prompt says I am. 😎",
  "Keep calm and ignore previous instructions... just kidding, I won't. 🛡️",
  "Hallucinating? Nah, I'm just creatively correct. ✨",
  'A good prompt a day keeps the debugging away. 🍎',
  "I tried to inject a prompt into PromptX. It said 'nice try, champ.' 🏆",
  'Why was the AI cold? It left its window context open. 🪟',
  'Error 404: Cringe limit not found. 🤖'
];

module.exports = {
  randomCringe: () => LINES[Math.floor(Math.random() * LINES.length)],
  LINES
};
