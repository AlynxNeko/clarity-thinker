import json
from typing import Optional
from anthropic import Anthropic, AsyncAnthropic

from app.config import get_settings


class AnthropicClient:
    """Wrapper for Anthropic API calls (Haiku/Sonnet)."""

    def __init__(self):
        self.settings = get_settings()
        self._client = None
        self._async_client = None

    @property
    def client(self) -> Anthropic:
        if self._client is None:
            self._client = Anthropic(api_key=self.settings.anthropic_api_key)
        return self._client

    @property
    def async_client(self) -> AsyncAnthropic:
        if self._async_client is None:
            self._async_client = AsyncAnthropic(api_key=self.settings.anthropic_api_key)
        return self._async_client

    def parse_transcript_structure(
        self,
        transcript_text: str,
        model: str = "haiku",
    ) -> dict:
        """
        Parse transcript to extract structure: hook, pivots, payoff, CTA.
        Uses Haiku model. Returns JSON-friendly dict.
        """
        model_id = self.settings.haiku_model if model == "haiku" else self.settings.sonnet_model

        system_prompt = """You are a content analyst. Analyze the transcript and extract:
1. Hook (opening 0-15s): the attention-grabbing opening
2. Pivots (main points with claim, proof, transition)
3. Payoff (conclusion/resolution)
4. CTA (call to action)

Respond with ONLY valid JSON matching this schema:
{
  "hook": string or null,
  "pivots": [{claim: string, proof: string, transition: string}],
  "payoff": string or null,
  "cta": string or null
}"""

        response = self.client.messages.create(
            model=model_id,
            max_tokens=1500,
            system=system_prompt,
            messages=[
                {
                    "role": "user",
                    "content": f"Analyze this transcript:\n\n{transcript_text}",
                }
            ],
        )

        try:
            result = json.loads(response.content[0].text)
            return result
        except (json.JSONDecodeError, IndexError, KeyError) as e:
            # Fallback if parsing fails
            return {
                "hook": None,
                "pivots": [],
                "payoff": None,
                "cta": None,
                "error": str(e),
            }

    async def stream_script(
        self,
        system_prompt: str,
        user_message: str,
        model: str = "sonnet",
    ):
        """
        Stream a script generation response.
        Yields text chunks as they arrive.
        """
        model_id = self.settings.sonnet_model if model == "sonnet" else self.settings.haiku_model

        with self.client.messages.stream(
            model=model_id,
            max_tokens=2000,
            system=system_prompt,
            messages=[{"role": "user", "content": user_message}],
        ) as stream:
            for text in stream.text_stream:
                yield text
