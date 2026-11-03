from fastapi import APIRouter, Request

from app.api.schemas import ChatRequest, ChatResponse

router = APIRouter()


@router.post(
    "/api/v1/chat",
    response_model=ChatResponse,
    response_model_by_alias=True,
    response_model_exclude_none=True,
)
async def chat(body: ChatRequest, request: Request) -> ChatResponse:
    outcome = await request.app.state.pipeline.answer(body)
    return outcome.response
