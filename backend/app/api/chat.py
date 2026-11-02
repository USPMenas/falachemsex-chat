import uuid

from fastapi import APIRouter

from app.api.schemas import ChatRequest, ChatResponse

router = APIRouter()

# Placeholder until the answer pipeline exists: proves the API contract end to end.
SKELETON_REPLY = (
    "Olá! O backend do FalaChemsex está em construção. "
    "Esta é uma resposta fixa de teste: sua mensagem chegou ao servidor, "
    "mas ainda não foi processada.\n\n"
    "> [!NOTE]\n"
    "> Em caso de emergência, ligue **192** (SAMU). "
    "Para apoio emocional, ligue **188** (CVV)."
)


def new_message_id() -> str:
    return f"msg_{uuid.uuid4().hex}"


@router.post(
    "/api/v1/chat",
    response_model=ChatResponse,
    response_model_by_alias=True,
    response_model_exclude_none=True,
)
async def chat(_: ChatRequest) -> ChatResponse:
    return ChatResponse(message_id=new_message_id(), content=SKELETON_REPLY, safety_level="normal")
