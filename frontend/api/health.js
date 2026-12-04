export default async function handler(req, res) {
  const configured = Boolean(
    process.env.GEMINI_API_KEY ||
      process.env.GROQ_API_KEY ||
      process.env.AWS_BEARER_TOKEN_BEDROCK
  );
  res.status(200).json({
    status: "ok",
    runtime: "vercel-serverless",
    configured,
  });
}
