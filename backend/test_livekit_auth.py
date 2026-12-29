import asyncio
from dotenv import dotenv_values
from livekit import api
from livekit.protocol.room import ListRoomsRequest

# Read the original saved LiveKit credentials
credentials = dotenv_values(".env.saved")

async def main():
    try:
        async with api.LiveKitAPI(
            url=credentials["LIVEKIT_URL"],
            api_key=credentials["LIVEKIT_API_KEY"],
            api_secret=credentials["LIVEKIT_API_SECRET"]
        ) as client:

            result = await client.room.list_rooms(
                ListRoomsRequest()
            )

            print("Cloud authentication: SUCCESS")
            print("Rooms found:", len(result.rooms))

    except Exception as error:
        print("Cloud authentication: FAILED")
        print("Error type:", type(error).__name__)
        print("HTTP status:", getattr(error, "status", None))


asyncio.run(main())