curl --request POST \
  --url https://aifa-chatbot.sandpod.ir/v1/audio/transcriptions \
  --header 'authorization: Bearer 617Y2' \
  --header 'x-user-id: token2' \
  --cookie cookiesession1=678B299D8FBC7A0BBC30454A5084F36F \
  --form model=AIFA-asr-telegram \
  --form file= \
  --form =