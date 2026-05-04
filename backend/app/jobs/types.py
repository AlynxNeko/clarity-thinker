from enum import StrEnum


class JobType(StrEnum):
    deep_research = "deep_research"
    voice_extract = "voice_extract"
    transcribe = "transcribe"
    shorts_pick = "shorts_pick"


class JobStatus(StrEnum):
    queued = "queued"
    running = "running"
    done = "done"
    error = "error"
