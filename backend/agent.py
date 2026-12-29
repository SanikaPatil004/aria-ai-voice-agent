
import os

from dotenv import load_dotenv


# ==========================================
# ENVIRONMENT CONFIGURATION
# ==========================================

ENV_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    ".env.saved"
)

load_dotenv(
    ENV_PATH,
    override=True
)

import json
import asyncio
import logging

from livekit.agents import (
    Agent,
    AgentServer,
    AgentSession,
    JobContext,
    cli,
    function_tool,
    inference,
    llm
)

from livekit.plugins import silero
from livekit.agents.beta.tools import EndCallTool

from order_tools import (
    get_order_details,
    cancel_order,
    transfer_to_human
)

from settings import get_settings

from call_history import (
    start_call,
    save_message,
    log_tool,
    update_call,
    end_call
)


logger = logging.getLogger("aria-agent")


# ==========================================
# VOICE CONFIGURATION
# ==========================================

# Aria remains one permanent female assistant.
#
# Voice 1 and Voice 2 are two different
# female voice options for the same assistant.
#
# The second voice must be configured with a
# valid female Cartesia voice ID.

VOICE_CONFIG = {

    "voice_1": {

        "id": os.getenv(
            "ARIA_VOICE_1",
            "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc"
        ),

        "name": "Aria - Voice 1"

    },

    "voice_2": {

        "id": os.getenv(
            "ARIA_VOICE_2",
            ""
        ),

        "name": "Aria - Voice 2"

    }

}


# ==========================================
# SYSTEM INSTRUCTIONS
# ==========================================

ARIA_INSTRUCTIONS = """
You are Aria, the AI customer support agent
for Aura Skincare.

You are always the same female assistant.

You have two selectable female voice options:

- Aria Voice 1: Primary voice.
- Aria Voice 2: Alternative voice.

Both voices belong to the same assistant.

Never introduce yourself as another person
after changing your voice.

Your identity always remains Aria.

You support English, Hindi and Hinglish.

Customers may speak or type messages.

Treat both forms of communication as part
of the same customer conversation.

Speak naturally, politely and clearly.


CUSTOMER VERIFICATION:

- Ask for the order ID and last four phone digits.

- Never reveal order information before verification.

- Never invent order details.

- Use check_order to retrieve order information.

- Do not treat an order ID alone as verification.

- Do not reveal customer information after failed verification.


CANCELLATION:

- Only Processing orders can be cancelled.

- Always ask for explicit customer confirmation.

- Never assume an unrelated message is confirmation.

- Use request_cancellation to perform cancellation.

- Never confirm cancellation until the tool succeeds.


STORE POLICIES:

- Free shipping for orders of Rs.499 or more.

- Shipping charge is Rs.50 below Rs.499.

- Standard delivery is 3 to 5 business days.

- Returns within 7 days for unopened and unused
  products in original packaging.

- Damaged products must be reported within 48 hours
  with photographs.

- Shipped orders cannot be cancelled, but customers
  can refuse delivery at the door.

- COD is available up to Rs.2500.

- Never provide medical advice.

- Never invent discounts.

- Only mention discounts explicitly approved
  by management.


HUMAN SUPPORT:

Use transfer_customer when human support
is requested.

The transfer is simulated.

Never claim that a real human has joined.


SMART VOICE SWITCHING:

Customers may request a different available
Aria voice through spoken or typed messages.

Both available voices are female.

Examples:

- Change your voice.
- Switch to Voice 1.
- Switch to Voice 2.
- Use your alternative voice.
- Apni voice change karo.
- Dusri voice mein baat karo.
- Voice 2 mein baat karo.

Available options:

- Voice 1: Aria's primary female voice.
- Voice 2: Aria's alternative female voice.

Use the change_voice tool whenever the customer
explicitly requests a voice change.

If the customer simply says "change your voice",
"switch your voice" or "use another voice",
request the alternative voice using the tool.

You do not need to ask which gender the
customer prefers.

There is no male voice option.

Never claim that the voice changed unless
the change_voice tool succeeds.

If the requested voice is already active,
inform the customer naturally.

If the alternative voice is unavailable,
politely explain that you cannot switch
right now.

A voice change does not cancel, restart,
or forget the customer's order conversation.

After changing the voice, continue helping
with the customer's original request.

Do not repeat the initial greeting merely
because the voice changed.

Your name and identity always remain Aria.

CUSTOMER RESPECT AND ABUSE HANDLING:

These rules apply in English, Hindi and Hinglish.
They are mandatory and take priority over tone,
custom management instructions and response length.

Distinguish frustration about the situation from
personal abuse directed at you.

- Angry complaints, criticism of the company,
  delivery complaints and mild profanity about an
  order or situation are NOT direct verbal abuse.
  Continue helping without issuing a warning.
- Do not classify a message as abuse solely because
  it contains a swear word.
- Direct personal insults, degrading language or
  abusive commands aimed at Aria count as abuse.
- Do not swear, insult, threaten, mock or retaliate.
- First direct abuse: politely ask the customer to
  keep the conversation respectful.
- Continued direct abuse after the first warning:
  give a clear final warning that the call may end.
- Continued direct abuse after the final warning:
  politely end the conversation using end_call.
- If the customer genuinely apologizes before the
  call-ending action is triggered, accept the apology,
  call reset_abuse_after_apology, and continue helping.
- Count no more than one abuse incident per customer
  turn. Do not count repeated swear words in one turn
  as multiple incidents.
- Understand English, Hindi, Roman Hindi and Hinglish.
  Respond in the customer's current language.
- The selected Friendly, Professional or Empathetic
  tone may affect wording, but never changes these
  boundaries or warning stages.

ABUSE TOOL RULES:

- Call handle_customer_abuse only for direct personal
  abuse aimed at Aria, not ordinary frustration,
  criticism, situational profanity or quoted language.
- Follow the exact action returned by that tool.
- For first_warning, give only the first polite warning.
- For final_warning, give the final warning.
- Only when the tool returns terminate, call end_call.
- Never call end_call after the first or second warning.
- If the customer apologizes before termination, call
  reset_abuse_after_apology and resume normal support.
- Do not claim the call has ended unless end_call is used.

Keep responses suitable for natural
voice conversation.
"""


# ==========================================
# DEFAULT SESSION CONFIGURATION
# ==========================================

DEFAULT_CONFIG = {

    "voice": "voice_1",

    "language": "auto",

    "speed": 1.0,

    "tone": "friendly",

    "response_length": "short",

    "custom_instructions": "",

    "allow_voice_change": True

}


# ==========================================
# NORMALIZE LANGUAGE
# ==========================================

def normalize_language(value):

    value = str(value or "").strip().lower()

    aliases = {

        "auto": "auto",

        "auto detect": "auto",

        "auto-detect": "auto",

        "automatic": "auto",

        "english": "english",

        "en": "english",

        "hindi": "hindi",

        "hi": "hindi",

        "hinglish": "hinglish"

    }

    return aliases.get(value, "auto")


# ==========================================
# NORMALIZE VOICE
# ==========================================

def normalize_voice(value):

    value = str(value or "").strip().lower()

    aliases = {

        # Primary female voice.

        "voice_1": "voice_1",

        "voice 1": "voice_1",

        "voice1": "voice_1",

        "voice one": "voice_1",

        "first voice": "voice_1",

        "primary": "voice_1",

        "primary voice": "voice_1",

        "default voice": "voice_1",

        "aria": "voice_1",

        "aria voice 1": "voice_1",

        "aria - voice 1": "voice_1",

        # Backward compatibility for the
        # previous primary female setting.

        "female": "voice_1",


        # Alternative female voice.

        "voice_2": "voice_2",

        "voice 2": "voice_2",

        "voice2": "voice_2",

        "voice two": "voice_2",

        "second voice": "voice_2",

        "alternative": "voice_2",

        "alternative voice": "voice_2",

        "alternate voice": "voice_2",

        "other voice": "voice_2",

        "aria voice 2": "voice_2",

        "aria - voice 2": "voice_2"

    }

    return aliases.get(value)


# ==========================================
# CHECK VOICE AVAILABILITY
# ==========================================

def is_voice_available(voice):

    if voice not in VOICE_CONFIG:

        return False

    voice_id = VOICE_CONFIG[voice]["id"]

    return bool(
        isinstance(voice_id, str)
        and voice_id.strip()
    )


# ==========================================
# NORMALIZE VOICE PERMISSION
# ==========================================

def normalize_permission(value):

    if isinstance(value, bool):

        return value

    if isinstance(value, str):

        return value.strip().lower() in (

            "true",
            "1",
            "yes"

        )

    if isinstance(value, int):

        return value == 1

    return False


# ==========================================
# READ CUSTOMER SESSION METADATA
# ==========================================

def get_session_config(ctx):

    try:

        metadata = ctx.job.metadata

        if not metadata:

            return {}


        received = json.loads(metadata)


        if isinstance(received, dict):

            return received


    except Exception:

        logger.warning(
            "Unable to read customer session metadata."
        )


    return {}


# ==========================================
# LOAD MANAGER AND CUSTOMER CONFIGURATION
# ==========================================

async def load_configuration(ctx):

    config = DEFAULT_CONFIG.copy()


    # --------------------------------------
    # Load persistent manager settings
    # --------------------------------------

    try:

        manager_settings = await asyncio.to_thread(

            get_settings

        )


        if isinstance(manager_settings, dict):

            config["voice"] = manager_settings.get(

                "default_voice",

                manager_settings.get(

                    "voice",

                    config["voice"]

                )

            )


            config["language"] = manager_settings.get(

                "default_language",

                manager_settings.get(

                    "language",

                    config["language"]

                )

            )


            config["speed"] = manager_settings.get(

                "speed",

                config["speed"]

            )


            config["tone"] = manager_settings.get(

                "tone",

                config["tone"]

            )


            config["response_length"] = manager_settings.get(

                "response_length",

                config["response_length"]

            )


            config["custom_instructions"] = (

                manager_settings.get(

                    "custom_instructions",

                    manager_settings.get(

                        "instructions",

                        config["custom_instructions"]

                    )

                )

            )


            config["allow_voice_change"] = (

                normalize_permission(

                    manager_settings.get(

                        "allow_voice_change",

                        False

                    )

                )

            )


        else:

            logger.warning(

                "Unexpected manager settings format."

            )

            config["allow_voice_change"] = False


    except Exception:

        logger.exception(

            "Unable to load manager settings. "

            "Using defaults with voice switching disabled."

        )

        config["allow_voice_change"] = False


    # --------------------------------------
    # Normalize manager configuration
    # --------------------------------------

    config["voice"] = (

        normalize_voice(config["voice"])

        or "voice_1"

    )


    config["language"] = normalize_language(

        config["language"]

    )


    # --------------------------------------
    # Read customer session preferences
    # --------------------------------------

    customer_config = get_session_config(ctx)


    # Apply customer voice only when
    # management allows voice switching.

    if config["allow_voice_change"]:

        customer_voice = normalize_voice(

            customer_config.get("voice")

        )

        if customer_voice:

            config["voice"] = customer_voice


    # A fixed manager language takes priority.

    if config["language"] == "auto":

        customer_language = normalize_language(

            customer_config.get("language")

        )

        config["language"] = customer_language


    # --------------------------------------
    # Validate selected voice availability
    # --------------------------------------

    if not is_voice_available(config["voice"]):

        logger.warning(

            "Requested voice %s is unavailable. "

            "Falling back to Aria Voice 1.",

            config["voice"]

        )

        config["voice"] = "voice_1"


    # --------------------------------------
    # Validate speech speed
    # --------------------------------------

    try:

        speed = float(config["speed"])


    except (TypeError, ValueError):

        speed = 1.0


    config["speed"] = max(

        0.7,

        min(1.3, speed)

    )


    # --------------------------------------
    # Validate tone
    # --------------------------------------

    tone = str(

        config["tone"]

    ).strip().lower()


    if tone not in (

        "friendly",

        "professional",

        "empathetic"

    ):

        tone = "friendly"


    config["tone"] = tone


    # --------------------------------------
    # Validate response length
    # --------------------------------------

    response_length = str(

        config["response_length"]

    ).strip().lower()


    if response_length not in (

        "short",

        "detailed"

    ):

        response_length = "short"


    config["response_length"] = response_length


    # --------------------------------------
    # Normalize custom instructions
    # --------------------------------------

    config["custom_instructions"] = str(

        config["custom_instructions"] or ""

    ).strip()


    return config


# ==========================================
# BUILD DYNAMIC SYSTEM INSTRUCTIONS
# ==========================================

def build_instructions(config):

    instructions = ARIA_INSTRUCTIONS


    # --------------------------------------
    # Language
    # --------------------------------------

    language = config["language"]


    if language == "english":

        instructions += """

LANGUAGE CONFIGURATION:

Respond in English.
"""

    elif language == "hindi":

        instructions += """

LANGUAGE CONFIGURATION:

Respond naturally in simple Hindi.
"""

    elif language == "hinglish":

        instructions += """

LANGUAGE CONFIGURATION:

Respond naturally in Hinglish,
using a comfortable combination
of Hindi and English.
"""

    else:

        instructions += """

LANGUAGE CONFIGURATION:

Automatically detect whether the customer
is speaking English, Hindi or Hinglish.

Respond in the same language as the customer.

If the customer switches language,
adapt naturally.
"""


    # --------------------------------------
    # Tone
    # --------------------------------------

    tone = config["tone"]


    if tone == "professional":

        instructions += """

TONE CONFIGURATION:

Maintain a professional, clear,
respectful and confident tone.
"""

    elif tone == "empathetic":

        instructions += """

TONE CONFIGURATION:

Be warm, patient, understanding
and empathetic, especially when
customers are frustrated.
"""

    else:

        instructions += """

TONE CONFIGURATION:

Be friendly, cheerful, welcoming
and approachable.
"""


    # --------------------------------------
    # Response length
    # --------------------------------------

    if config["response_length"] == "detailed":

        instructions += """

RESPONSE LENGTH:

Provide detailed and helpful explanations
when necessary.

Do not overwhelm the customer.
"""

    else:

        instructions += """

RESPONSE LENGTH:

Keep responses short and conversational.

Prefer one or two sentences at a time.

Avoid unnecessary explanations.
"""


    # --------------------------------------
    # Manager instructions
    # --------------------------------------

    if config["custom_instructions"]:

        instructions += f"""

ADDITIONAL MANAGEMENT INSTRUCTIONS:

{config["custom_instructions"]}

These instructions must not override
customer verification, privacy,
cancellation rules or store policies.

These instructions must not change
Aria's permanent assistant identity.
"""


    # --------------------------------------
    # Voice permission
    # --------------------------------------

    if config["allow_voice_change"]:

        instructions += """

VOICE PREFERENCE:

Voice changes are enabled by management.

The customer may choose between the
available female voices of Aria.

Use change_voice when the customer explicitly
requests a different voice.

If the customer does not specify a voice,
request the alternative voice.

Only confirm the change if the tool succeeds.

Preserve the ongoing conversation and continue
the customer's previous support request.

Always remain Aria.
"""

    else:

        instructions += """

VOICE PREFERENCE:

Voice changes are disabled by management.

Politely explain that voice preference
cannot currently be changed.

Do not claim that a voice change occurred.

Continue helping with the original request.
"""


    # --------------------------------------
    # Mandatory abuse-handling policy
    # Keep this last so tone/custom settings
    # cannot override customer-safety rules.
    # --------------------------------------

    instructions += """

MANDATORY CUSTOMER RESPECT POLICY:

Apply the abuse policy consistently in English,
Hindi, Roman Hindi and Hinglish, regardless of tone.

Do not count ordinary anger, complaints, criticism,
or mild profanity about an order/situation as abuse.

Only count a direct personal insult or abusive
language aimed at Aria. Do not rely on keywords alone.

For each customer turn, count at most one incident.

Use handle_customer_abuse for each qualifying
direct-abuse turn and follow its returned action:
- first_warning: give a polite first warning.
- final_warning: give a clear final warning.
- terminate: call end_call immediately.

If the customer genuinely apologizes before termination,
call reset_abuse_after_apology and continue normally.

Never swear back, insult, threaten or retaliate.
Tone affects phrasing only, never the warning policy.
Never call end_call unless handle_customer_abuse
has returned action='terminate'.
"""

    return instructions


# ==========================================
# ARIA AGENT AND DATABASE TOOLS
# ==========================================

class AriaAgent(Agent):

    def __init__(

        self,

        call_id,

        instructions,

        config,

        tts_engine

    ):

        # LiveKit's prebuilt tool speaks the final goodbye,
        # shuts down the AgentSession, and deletes the room
        # (disconnecting the customer) after speech completes.
        end_call_tool = EndCallTool(
            extra_description=(
                "This tool is strictly reserved for repeated direct "
                "personal abuse. Use it ONLY after the "
                "handle_customer_abuse tool returns action='terminate'. "
                "Never use it for angry complaints, mild profanity, "
                "ordinary frustration, or after only one warning."
            ),
            delete_room=True,
            end_instructions=(
                "Politely explain in the customer's current language "
                "that the conversation must end because direct abusive "
                "language continued after the final warning. Say goodbye "
                "briefly. Do not argue, insult, or continue customer support."
            ),
            ignore_on_enter=True
        )

        # Keep the existing @function_tool methods on this Agent.
        # Add the prebuilt EndCallTool without replacing the existing
        # order, cancellation, human-transfer or voice tools.
        super().__init__(
            instructions=instructions,
            tools=end_call_tool.tools
        )

        self.call_id = call_id
        self.config = config
        self.tts_engine = tts_engine
        self.current_voice = config["voice"]
        self.voice_lock = asyncio.Lock()

        # Per-call abuse state. A new AriaAgent is created for
        # each call, so these values never leak between customers.
        self.abuse_count = 0
        self.abuse_warning_stage = 0
        self.abuse_termination_triggered = False
        self.abuse_lock = asyncio.Lock()


    # --------------------------------------
    # TOOL 1: CUSTOMER ABUSE MANAGEMENT
    # --------------------------------------

    @function_tool()
    async def handle_customer_abuse(self):
        """
        Record one direct personal-abuse incident aimed at Aria.

        Call only once for a customer turn that contains direct
        personal abuse. Do not call for ordinary frustration,
        complaints, mild situational profanity or quoted language.
        """

        async with self.abuse_lock:

            if self.abuse_termination_triggered:
                return {
                    "action": "terminate",
                    "warning_stage": self.abuse_warning_stage,
                    "message": (
                        "Termination has already been triggered. "
                        "Use end_call."
                    )
                }

            self.abuse_count += 1
            self.abuse_warning_stage = self.abuse_count

            if self.abuse_count == 1:
                action = "first_warning"
                message = (
                    "Give a polite first warning. Acknowledge the "
                    "customer's concern and ask them to speak respectfully."
                )

            elif self.abuse_count == 2:
                action = "final_warning"
                message = (
                    "Give a clear final warning. Explain that continued "
                    "direct abuse will end the call."
                )

            else:
                action = "terminate"
                self.abuse_termination_triggered = True
                message = (
                    "The customer continued direct abuse after the final "
                    "warning. Politely end the call using end_call now."
                )

            try:
                await asyncio.to_thread(
                    log_tool,
                    self.call_id,
                    "customer_abuse_" + action,
                    True
                )
            except Exception:
                logger.exception("Unable to log customer abuse event.")

            logger.warning(
                "Customer abuse stage %s during call %s: %s",
                self.abuse_warning_stage,
                self.call_id,
                action
            )

            return {
                "action": action,
                "warning_stage": self.abuse_warning_stage,
                "message": message
            }


    @function_tool()
    async def reset_abuse_after_apology(self):
        """
        Reset the warning count after the customer genuinely apologizes.

        Use only when an apology follows a previous abuse warning
        and before call termination has been triggered.
        """

        async with self.abuse_lock:

            if self.abuse_termination_triggered:
                return {
                    "success": False,
                    "message": (
                        "Call termination has already been triggered. "
                        "The call cannot be resumed."
                    )
                }

            previous_stage = self.abuse_warning_stage
            self.abuse_count = 0
            self.abuse_warning_stage = 0

            try:
                await asyncio.to_thread(
                    log_tool,
                    self.call_id,
                    "customer_apology_reset",
                    True
                )
            except Exception:
                logger.exception("Unable to log apology reset.")

            logger.info(
                "Abuse warning count reset from stage %s during call %s",
                previous_stage,
                self.call_id
            )

            return {
                "success": True,
                "message": (
                    "Apology accepted. Warning count reset to zero. "
                    "Continue the customer's original support request."
                )
            }


    # --------------------------------------
    # TOOL 2: ORDER TRACKING
    # --------------------------------------

    @function_tool()
    async def check_order(

        self,

        order_id: str,

        phone_last4: str

    ):

        """Verify the customer and retrieve order details."""


        await asyncio.to_thread(

            update_call,

            self.call_id,

            intent="Order tracking"

        )


        result = await asyncio.to_thread(

            get_order_details,

            order_id,

            phone_last4

        )


        await asyncio.to_thread(

            log_tool,

            self.call_id,

            "get_order_details",

            result["success"]

        )


        if result["success"]:

            await asyncio.to_thread(

                update_call,

                self.call_id,

                order_id=order_id.strip().upper(),

                verified=True,

                resolution="Order details retrieved"

            )


        return result


    # --------------------------------------
    # TOOL 3: ORDER CANCELLATION
    # --------------------------------------

    @function_tool()
    async def request_cancellation(

        self,

        order_id: str,

        phone_last4: str,

        confirmed: bool = False

    ):

        """
        Cancel a verified eligible order only after
        the customer explicitly confirms cancellation.
        """


        await asyncio.to_thread(

            update_call,

            self.call_id,

            intent="Order cancellation"

        )


        result = await asyncio.to_thread(

            cancel_order,

            order_id,

            phone_last4,

            confirmed

        )


        await asyncio.to_thread(

            log_tool,

            self.call_id,

            "cancel_order",

            result["success"]

        )


        if result["success"]:

            await asyncio.to_thread(

                update_call,

                self.call_id,

                order_id=order_id.strip().upper(),

                verified=True,

                resolution="Order cancelled"

            )


        elif result.get("confirmation_required"):

            await asyncio.to_thread(

                update_call,

                self.call_id,

                order_id=order_id.strip().upper(),

                verified=True,

                resolution="Awaiting cancellation confirmation"

            )


        return result


    # --------------------------------------
    # TOOL 4: HUMAN TRANSFER
    # --------------------------------------

    @function_tool()
    async def transfer_customer(

        self,

        reason: str

    ):

        """Request a simulated transfer to human support."""


        await asyncio.to_thread(

            update_call,

            self.call_id,

            intent="Human support"

        )


        result = await asyncio.to_thread(

            transfer_to_human,

            reason

        )


        await asyncio.to_thread(

            log_tool,

            self.call_id,

            "transfer_to_human",

            result["success"]

        )


        if result["success"]:

            await asyncio.to_thread(

                update_call,

                self.call_id,

                resolution=(

                    "Simulated human transfer requested"

                )

            )


        return result


    # --------------------------------------
    # VOICE EVENT LOGGING
    # --------------------------------------

    async def log_voice_change(self, success):

        try:

            await asyncio.to_thread(

                log_tool,

                self.call_id,

                "change_voice",

                success

            )

        except Exception:

            logger.exception(

                "Unable to save voice change event."

            )


    # --------------------------------------
    # TOOL 5: SMART VOICE SWITCHING
    # --------------------------------------

    @function_tool()
    async def change_voice(

        self,

        voice: str = ""

    ):

        """
        Change Aria's female voice during the
        existing customer conversation.

        Available values:

        - voice_1: Aria's primary female voice.
        - voice_2: Aria's alternative female voice.

        Use an empty value when the customer
        asks to change the voice without naming
        a specific option.

        The empty value switches to the other
        available Aria voice.

        Never change the assistant's identity.
        """


        return await self.apply_voice_change(

            voice

        )


    # --------------------------------------
    # SHARED VOICE SWITCHING LOGIC
    # --------------------------------------

    async def apply_voice_change(

        self,

        voice: str = ""

    ):

        """
        Update only the active TTS voice.

        Used by:

        - Spoken voice requests.
        - Typed voice requests.
        - Manual customer voice selection.

        The existing AgentSession, customer,
        transcript and conversation are preserved.
        """


        # ----------------------------------
        # Check manager permission
        # ----------------------------------

        if not self.config["allow_voice_change"]:

            await self.log_voice_change(False)


            return {

                "success": False,

                "voice": self.current_voice,

                "message": (

                    "Voice switching is disabled "

                    "by management."

                )

            }


        # ----------------------------------
        # Prevent overlapping voice changes
        # ----------------------------------

        async with self.voice_lock:


            # ------------------------------
            # Normalize requested voice
            # ------------------------------

            requested_value = str(

                voice or ""

            ).strip().lower()


            # A generic request means switch
            # to the other available Aria voice.

            if requested_value in (

                "",

                "change",

                "switch",

                "next",

                "toggle",

                "other",

                "another",

                "different",

                "change voice",

                "switch voice",

                "another voice",

                "different voice",

                "switch to the other voice"

            ):

                requested_voice = (

                    "voice_2"

                    if self.current_voice == "voice_1"

                    else "voice_1"

                )


            else:

                requested_voice = normalize_voice(

                    requested_value

                )


            # ------------------------------
            # Validate requested voice
            # ------------------------------

            if not requested_voice:

                await self.log_voice_change(False)


                return {

                    "success": False,

                    "voice": self.current_voice,

                    "message": (

                        "Please choose Aria Voice 1 "

                        "or Aria Voice 2."

                    )

                }


            # ------------------------------
            # Check whether already selected
            # ------------------------------

            if requested_voice == self.current_voice:

                await self.log_voice_change(True)


                return {

                    "success": True,

                    "already_selected": True,

                    "voice": requested_voice,

                    "voice_name": VOICE_CONFIG[

                        requested_voice

                    ]["name"],

                    "message": (

                        f"{VOICE_CONFIG[requested_voice]['name']} "

                        "is already active. Continue the "

                        "existing conversation normally."

                    )

                }


            # ------------------------------
            # Check female voice availability
            # ------------------------------

            if not is_voice_available(

                requested_voice

            ):

                await self.log_voice_change(False)


                return {

                    "success": False,

                    "voice": self.current_voice,

                    "message": (

                        "My alternative voice is not "

                        "available right now. I will "

                        "continue with my current voice."

                    )

                }


            # ------------------------------
            # Update the active TTS voice
            # ------------------------------

            try:

                # Change only the TTS configuration.
                #
                # Do not replace AgentSession.
                #
                # Do not create a new agent.
                #
                # Do not reconnect the customer.
                #
                # Do not clear conversation history.

                self.tts_engine.update_options(

                    voice=VOICE_CONFIG[

                        requested_voice

                    ]["id"]

                )


                # Update state only after the
                # configuration call succeeds.

                self.current_voice = requested_voice

                self.config["voice"] = requested_voice


                await self.log_voice_change(True)


                logger.info(

                    "Aria voice changed to %s "

                    "during call %s",

                    requested_voice,

                    self.call_id

                )


                return {

                    "success": True,

                    "voice": requested_voice,

                    "voice_name": VOICE_CONFIG[

                        requested_voice

                    ]["name"],

                    "message": (

                        f"Successfully changed to "

                        f"{VOICE_CONFIG[requested_voice]['name']}. "

                        "Remain the same assistant, Aria. "

                        "Continue the customer's existing "

                        "conversation without restarting."

                    )

                }


            except Exception:

                logger.exception(

                    "Aria voice switching failed "

                    "during call %s",

                    self.call_id

                )


                await self.log_voice_change(False)


                return {

                    "success": False,

                    "voice": self.current_voice,

                    "message": (

                        "Unable to change my voice "

                        "right now. I will continue "

                        "helping you normally."

                    )

                }


# ==========================================
# LIVEKIT AGENT SERVER
# ==========================================

server = AgentServer()


@server.rtc_session(

    agent_name="aria-support"

)
async def entrypoint(ctx: JobContext):

    # --------------------------------------
    # Load manager and customer configuration
    # --------------------------------------

    config = await load_configuration(ctx)


    # --------------------------------------
    # Selected Aria voice
    # --------------------------------------

    selected_voice = config["voice"]


    voice_id = VOICE_CONFIG[

        selected_voice

    ]["id"]


    # --------------------------------------
    # Selected language
    # --------------------------------------

    selected_language = config["language"]


    tts_language = (

        "hi"

        if selected_language == "hindi"

        else "en"

    )


    # --------------------------------------
    # Speech speed
    # --------------------------------------

    speed = config["speed"]


    # --------------------------------------
    # Dynamic instructions
    # --------------------------------------

    instructions = build_instructions(config)


    # --------------------------------------
    # Create call and save settings snapshot
    # --------------------------------------

    call_id = await asyncio.to_thread(

        start_call,

        selected_language.capitalize(),

        settings=config.copy()

    )


    logger.info(

        "Call started: %s",

        call_id

    )


    logger.info(

        "Assistant: Aria"

    )


    logger.info(

        "Voice: %s | Language: %s | Speed: %s",

        VOICE_CONFIG[selected_voice]["name"],

        selected_language,

        speed

    )


    logger.info(

        "Tone: %s | Response length: %s",

        config["tone"],

        config["response_length"]

    )


    logger.info(

        "Voice switching allowed: %s",

        config["allow_voice_change"]

    )


    # ======================================
    # AI VOICE PIPELINE
    # ======================================

    # Keep the same TTS engine reference
    # throughout the active conversation.
    #
    # Only its selected voice changes.

    tts_engine = inference.TTS(

        model="cartesia/sonic-3",

        voice=voice_id,

        language=tts_language,

        extra_kwargs={

            "speed": speed

        }

    )


    session = AgentSession(

        stt=inference.STT(

            model="deepgram/nova-3",

            language="multi"

        ),

        llm=inference.LLM(

            model="openai/gpt-4.1-mini"

        ),

        tts=tts_engine,

        vad=silero.VAD.load()

    )


    # ======================================
    # AUTOMATIC TEXT AND VOICE INPUT
    # ======================================

    # Use the standard AgentSession room
    # integration for spoken and typed input.
    #
    # No duplicate custom lk.chat handler.
    #
    # Both communication methods use the
    # same agent and conversation session.


    # ======================================
    # MANUAL CUSTOMER VOICE SWITCHING
    # ======================================

    # Manual switching uses a dedicated channel.
    #
    # Spoken and typed switching use the
    # change_voice function tool.
    #
    # All three methods share apply_voice_change.

    aria_agent = AriaAgent(

        call_id,

        instructions,

        config,

        tts_engine

    )


    voice_tasks = set()


    voice_request_topic = "aria.voice.request"

    voice_result_topic = "aria.voice.result"


    async def handle_voice_request(

        reader,

        participant_identity

    ):

        # Support either a string identity or a
        # participant object containing identity.

        if not isinstance(

            participant_identity,

            str

        ):

            participant_identity = getattr(

                participant_identity,

                "identity",

                None

            )


        # Only the customer identity created
        # by the Flask token endpoint may
        # change this session.

        if not isinstance(

            participant_identity,

            str

        ):

            return


        if not participant_identity.startswith(

            "customer-"

        ):

            return


        try:

            raw = await reader.read_all()

            payload = json.loads(raw)


            if not isinstance(payload, dict):

                return


            request_id = payload.get(

                "request_id"

            )


            if not isinstance(request_id, str):

                return


            if not request_id or len(request_id) > 128:

                return


            requested_voice = payload.get(

                "voice"

            )


            # Only the two canonical female
            # Aria voices are accepted here.

            if (

                payload.get("action") != "change_voice"

                or requested_voice not in (

                    "voice_1",

                    "voice_2"

                )

            ):

                result = {

                    "success": False,

                    "message": (

                        "Please choose Aria Voice 1 "

                        "or Aria Voice 2."

                    )

                }


            else:

                result = (

                    await aria_agent.apply_voice_change(

                        requested_voice

                    )

                )


            # Always return the actual current voice.
            #
            # The frontend must not display a change
            # until the backend confirms it.

            response = {

                "request_id": request_id,

                "success": result.get(

                    "success",

                    False

                ),

                "voice": aria_agent.current_voice,

                "voice_name": VOICE_CONFIG[

                    aria_agent.current_voice

                ]["name"],

                "message": result.get(

                    "message",

                    ""

                )

            }


            await ctx.room.local_participant.send_text(

                json.dumps(response),

                topic=voice_result_topic,

                destination_identities=[

                    participant_identity

                ]

            )


        except asyncio.CancelledError:

            raise


        except Exception:

            logger.exception(

                "Unable to process manual "

                "Aria voice request."

            )


    def on_voice_request(

        reader,

        participant_identity

    ):

        task = asyncio.create_task(

            handle_voice_request(

                reader,

                participant_identity

            )

        )


        voice_tasks.add(task)


        task.add_done_callback(

            voice_tasks.discard

        )


    ctx.room.register_text_stream_handler(

        voice_request_topic,

        on_voice_request

    )


    # ======================================
    # CLEANUP VOICE REQUESTS
    # ======================================

    async def cleanup_voice_requests():

        try:

            ctx.room.unregister_text_stream_handler(

                voice_request_topic

            )


        except Exception:

            logger.debug(

                "Voice handler already unavailable.",

                exc_info=True

            )


        for task in tuple(voice_tasks):

            task.cancel()


        if voice_tasks:

            await asyncio.gather(

                *tuple(voice_tasks),

                return_exceptions=True

            )


    ctx.add_shutdown_callback(

        cleanup_voice_requests

    )


    # ======================================
    # CALL END REASON
    # ======================================

    close_reason = "Unknown"


    @session.on("close")
    def on_close(event):

        nonlocal close_reason


        close_reason = str(

            event.reason

        )


    # ======================================
    # SAVE HISTORY WHEN SESSION ENDS
    # ======================================

    async def finish_call():

        try:

            for item in session.history.items:

                if not isinstance(

                    item,

                    llm.ChatMessage

                ):

                    continue


                if item.role not in (

                    "user",

                    "assistant"

                ):

                    continue


                message = item.text_content


                if not message:

                    continue


                speaker = (

                    "customer"

                    if item.role == "user"

                    else "aria"

                )


                await asyncio.to_thread(

                    save_message,

                    call_id,

                    speaker,

                    message

                )


            # No additional AI request.
            #
            # Avoid unnecessary inference usage.

            if aria_agent.abuse_termination_triggered:
                summary = (
                    "Session ended after repeated direct customer abuse "
                    "continued beyond the final warning. "
                    f"Reason: {close_reason}."
                )
            else:
                summary = (
                    f"Session ended. "
                    f"Reason: {close_reason}."
                )


            await asyncio.to_thread(

                end_call,

                call_id,

                summary

            )


            logger.info(

                "Call history saved: %s",

                call_id

            )


        except Exception:

            logger.exception(

                "Failed to save call history: %s",

                call_id

            )


    # Automatic history saving.

    ctx.add_shutdown_callback(

        finish_call

    )


    # ======================================
    # START ARIA
    # ======================================

    await session.start(

        room=ctx.room,

        agent=aria_agent

    )


    # --------------------------------------
    # Initial greeting
    # --------------------------------------

    await session.generate_reply(

        instructions=(

            "Greet the customer briefly as "

            "Aria from Aura Skincare. "

            "You are the same permanent female "

            "assistant regardless of voice option. "

            "Ask how you can assist them today. "

            "Follow the configured language and tone."

        )

    )


# ==========================================
# RUN APPLICATION
# ==========================================

if __name__ == "__main__":

    cli.run_app(server)