import uuid

from fastapi import APIRouter

from app.api.schemas import ChatRequest, ChatResponse

router = APIRouter()

# Step 1 placeholder: proves the contract end to end. Replaced by the pipeline in step 5.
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
