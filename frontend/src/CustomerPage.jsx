import { API_BASE } from "./config";
import {
  useEffect,
  useRef,
  useState
} from "react";

import {
  Room,
  RoomEvent,
  Track
} from "livekit-client";

import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  Volume2,
  Sparkles,
  RotateCcw,
  Keyboard,
  AudioLines
} from "lucide-react";


const TOKEN_API = `${API_BASE}/api/livekit/token`;

const VOICE_REQUEST_TOPIC = "aria.voice.request";

const VOICE_RESULT_TOPIC = "aria.voice.result";

const VOICE_TIMEOUT = 15000;

const BACKEND_WAKE_ATTEMPTS = 6;
const BACKEND_WAKE_TIMEOUT = 12000;
const BACKEND_RETRY_DELAY = 2000;

function createAbortError() {
  return new DOMException("Request cancelled.", "AbortError");
}

function waitForRetry(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);

    function onAbort() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(createAbortError());
    }

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function fetchWithRetry(
  url,
  options = {},
  {
    signal,
    attempts = BACKEND_WAKE_ATTEMPTS,
    timeoutMs = BACKEND_WAKE_TIMEOUT,
    delayMs = BACKEND_RETRY_DELAY,
    retryNetworkErrors = true,
    onRetry,
    validateResponse
  } = {}
) {
  let lastError = new Error("Backend is unavailable.");

  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (signal?.aborted) throw createAbortError();

    const controller = new AbortController();
    let timedOut = false;

    const onAbort = () => controller.abort();

    signal?.addEventListener("abort", onAbort, { once: true });

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      });

      if (response.ok) {
        if (validateResponse) {
          try {
            await validateResponse(response.clone());
          } catch (validationError) {
            // A successful HTTP response with an invalid service payload
            // is treated as a failed readiness check and can be retried.
            validationError.retryable = true;
            throw validationError;
          }
        }

        return response;
      }

      const retryable = [429, 502, 503, 504].includes(response.status);

      lastError = new Error(
        `Backend returned HTTP ${response.status}.`
      );

      if (!retryable) throw lastError;

    } catch (err) {
      if (signal?.aborted) throw createAbortError();

      const isTimeout = timedOut;
      const isNetworkError = err instanceof TypeError;
      const isValidationError = err.retryable === true;

      if (!isTimeout && !isNetworkError && !isValidationError) {
        // HTTP errors thrown above are retried only if explicitly transient.
        if (!/HTTP (429|502|503|504)/.test(err.message)) {
          throw err;
        }
      }

      if (!retryNetworkErrors && (isTimeout || isNetworkError)) {
        throw err;
      }

      lastError = isTimeout
        ? new Error("The backend is taking longer than expected.")
        : err;

    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }

    if (attempt < attempts) {
      onRetry?.(attempt);
      await waitForRetry(delayMs, signal);
    }
  }

  throw lastError;
}



// ============================================
// ARIA VOICES
// ============================================

const VOICES = [

  {
    value: "voice_1",
    label: "Aria – Voice 1",
    description: "Primary voice"
  },

  {
    value: "voice_2",
    label: "Aria – Voice 2",
    description: "Alternative voice"
  }

];


const LANGUAGES = [

  { value: "english", label: "English" },

  { value: "hindi", label: "Hindi" },

  { value: "hinglish", label: "Hinglish" },

  { value: "auto", label: "Auto Detect" }

];


// ============================================
// HELPERS
// ============================================

function formatTime(seconds) {

  const minutes = Math.floor(seconds / 60);

  const remainingSeconds = seconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(
    remainingSeconds
  ).padStart(2, "0")}`;

}


function normalizeVoice(value) {

  const normalized = String(

    value || "voice_1"

  ).trim().toLowerCase();


  const aliases = {

    "voice_1": "voice_1",

    "voice 1": "voice_1",

    "voice1": "voice_1",

    "voice one": "voice_1",

    "first voice": "voice_1",

    "primary": "voice_1",

    "primary voice": "voice_1",

    "aria": "voice_1",

    "aria voice 1": "voice_1",

    "aria - voice 1": "voice_1",

    // Compatibility with old saved settings.

    "female": "voice_1",


    "voice_2": "voice_2",

    "voice 2": "voice_2",

    "voice2": "voice_2",

    "voice two": "voice_2",

    "second voice": "voice_2",

    "alternative": "voice_2",

    "alternative voice": "voice_2",

    "other voice": "voice_2",

    "aria voice 2": "voice_2",

    "aria - voice 2": "voice_2"

  };


  return aliases[normalized] || "voice_1";

}


function normalizeLanguage(value) {

  const normalized = String(

    value || "auto"

  ).toLowerCase();


  if (

    normalized.includes("hinglish")

  ) {

    return "hinglish";

  }


  if (

    normalized === "hi" ||

    normalized.includes("hindi")

  ) {

    return "hindi";

  }


  if (

    normalized === "en" ||

    normalized.includes("english")

  ) {

    return "english";

  }


  return "auto";

}


function normalizeBoolean(

  value,

  fallback = true

) {

  if (typeof value === "boolean") {

    return value;

  }


  if (typeof value === "number") {

    return value === 1;

  }


  if (typeof value === "string") {

    const normalized =

      value.trim().toLowerCase();


    if (

      ["true", "1", "yes"].includes(normalized)

    ) {

      return true;

    }


    if (

      ["false", "0", "no"].includes(normalized)

    ) {

      return false;

    }

  }


  return fallback;

}


function normalizeText(value) {

  return String(value)

    .trim()

    .toLowerCase()

    .replace(/\s+/g, " ");

}


function getVoiceName(value) {

  return normalizeVoice(value) === "voice_2"

    ? "Aria – Voice 2"

    : "Aria – Voice 1";

}


// ============================================
// EMPTY CONVERSATION ICON
// ============================================

function MessagePlaceholder() {

  return (

    <div

      style={{

        display: "flex",

        justifyContent: "center",

        marginBottom: "12px"

      }}

    >

      <AudioLines

        size={34}

        color="#8b5cf6"

      />

    </div>

  );

}


// ============================================
// CUSTOMER PAGE
// ============================================

export default function CustomerPage() {


  // ------------------------------------------
  // CALL STATES
  // ------------------------------------------

  const [active, setActive] = useState(false);

  const [connecting, setConnecting] =

    useState(false);

  // Render can sleep on the free tier. Wake it before enabling calls.
  const [backendState, setBackendState] = useState("checking");
  const [backendStage, setBackendStage] = useState("connecting");

  const [backendRetryCount, setBackendRetryCount] = useState(0);

  const [backendRetryKey, setBackendRetryKey] = useState(0);

  const callRequestControllerRef = useRef(null);


  // ------------------------------------------
  // CUSTOMER PREFERENCES
  // ------------------------------------------

  const [voice, setVoice] = useState("voice_1");

  const [language, setLanguage] = useState("auto");

  const [allowVoiceChange, setAllowVoiceChange] =

    useState(true);

  const [languageLocked, setLanguageLocked] =

    useState(false);

  const [settingsReady, setSettingsReady] =

    useState(false);


  // ------------------------------------------
  // CONVERSATION STATES
  // ------------------------------------------

  const [message, setMessage] = useState("");

  const [messages, setMessages] = useState([]);

  const [muted, setMuted] = useState(false);

  const [speaking, setSpeaking] = useState(false);

  const [status, setStatus] = useState("Ready");

  const [error, setError] = useState("");

  const [duration, setDuration] = useState(0);

  const [responseTime, setResponseTime] =

    useState(null);

  const [sending, setSending] = useState(false);


  // ------------------------------------------
  // VOICE SWITCHING STATES
  // ------------------------------------------

  const [voiceChanging, setVoiceChanging] =

    useState(false);

  const [pendingVoice, setPendingVoice] =

    useState(null);

  const [voiceNotice, setVoiceNotice] =

    useState("");


  // ------------------------------------------
  // REFERENCES
  // ------------------------------------------

  const roomRef = useRef(null);

  const messagesEndRef = useRef(null);

  const audioElementsRef = useRef([]);

  const generationRef = useRef(0);

  const connectingRef = useRef(false);

  const activeRef = useRef(false);

  const mutedRef = useRef(false);

  const speakingRef = useRef(false);

  const sendingRef = useRef(false);

  const voiceRef = useRef("voice_1");

  const voiceChangingRef = useRef(false);

  const pendingVoiceRef = useRef(null);

  const voiceTimeoutRef = useRef(null);

  const startTimeRef = useRef(null);

  const requestTimeRef = useRef(null);


  const managerDefaultsRef = useRef({

    voice: "voice_1",

    language: "auto"

  });


  const messageCounterRef = useRef(0);

  const voiceRequestCounterRef = useRef(0);

  const typedMessagesRef = useRef([]);

  const displayedIdsRef = useRef(new Set());


  // ============================================
  // KEEP CURRENT VOICE SYNCHRONIZED
  // ============================================

  const updateCurrentVoice = value => {

    const normalized = normalizeVoice(value);

    voiceRef.current = normalized;

    setVoice(normalized);

    return normalized;

  };



  // ============================================
  // CALL TIMER
  // ============================================

  useEffect(() => {

    if (!active) return;


    const timer = setInterval(() => {

      if (startTimeRef.current !== null) {

        setDuration(

          Math.floor(

            (Date.now() - startTimeRef.current) /

            1000

          )

        );

      }

    }, 1000);


    return () => clearInterval(timer);

  }, [active]);


  // ============================================
  // WAKE RENDER AUTOMATICALLY
  // ============================================

  useEffect(() => {
    const controller = new AbortController();

    setBackendState("checking");
    setBackendStage("connecting");
    setBackendRetryCount(0);
    setSettingsReady(false);

    const wakeBackend = async () => {
      try {
        // STEP 1: Wake the Flask service.
        await fetchWithRetry(
          `${API_BASE}/`,
          {
            method: "GET",
            cache: "no-store"
          },
          {
            signal: controller.signal,
            onRetry: attempt => {
              if (!controller.signal.aborted) {
                setBackendRetryCount(attempt);
              }
            }
          }
        );

        if (controller.signal.aborted) return;

        // STEP 2: Verify that the order API is responding with
        // the expected JSON payload before enabling Start Call.
        setBackendStage("verifying");
        setBackendRetryCount(0);

        await fetchWithRetry(
          `${API_BASE}/api/orders`,
          {
            method: "GET",
            cache: "no-store",
            headers: {
              Accept: "application/json"
            }
          },
          {
            signal: controller.signal,
            onRetry: attempt => {
              if (!controller.signal.aborted) {
                setBackendRetryCount(attempt);
              }
            },
            validateResponse: async response => {
              let data;

              try {
                data = await response.json();
              } catch (_) {
                throw new Error(
                  "Order service returned invalid JSON."
                );
              }

              if (!data || data.success !== true) {
                throw new Error(
                  "Order service did not confirm readiness."
                );
              }
            }
          }
        );

        if (!controller.signal.aborted) {
          setBackendStage("ready");
          setBackendState("ready");
        }
      } catch (err) {
        if (err.name !== "AbortError" && !controller.signal.aborted) {
          console.warn("ARIA backend unavailable:", err.message);
          setBackendStage("failed");
          setBackendState("failed");
        }
      }
    };

    wakeBackend();

    return () => controller.abort();
  }, [backendRetryKey]);


  // ============================================
  // LOAD MANAGER SETTINGS
  // ============================================

  useEffect(() => {

    if (backendState !== "ready") return;

    const controller = new AbortController();


    const loadSettings = async () => {

      try {

        const response = await fetch(

          `${API_BASE}/api/settings`,

          {

            signal: controller.signal

          }

        );


        if (!response.ok) {

          throw new Error(

            "Unable to load manager settings."

          );

        }


        const data = await response.json();

        const settings = data.settings || data;


        const defaultVoice = normalizeVoice(

          settings.default_voice ??

          settings.voice ??

          "voice_1"

        );


        const defaultLanguage = normalizeLanguage(

          settings.default_language ??

          settings.language ??

          "auto"

        );


        managerDefaultsRef.current = {

          voice: defaultVoice,

          language: defaultLanguage

        };


        updateCurrentVoice(defaultVoice);

        setLanguage(defaultLanguage);


        setAllowVoiceChange(

          normalizeBoolean(

            settings.allow_voice_change ??

            settings.allowVoiceChange,

            true

          )

        );


        setLanguageLocked(

          defaultLanguage !== "auto"

        );


      } catch (err) {

        if (err.name !== "AbortError") {

          console.warn(

            "Manager settings unavailable:",

            err.message

          );

        }


      } finally {

        if (!controller.signal.aborted) {

          setSettingsReady(true);

        }

      }

    };


    loadSettings();


    return () => controller.abort();

  }, [backendState]);


  // ============================================
  // ADD CONVERSATION MESSAGE
  // ============================================

  const addMessage = (

    role,

    text,

    id = null

  ) => {

    if (!text?.trim()) return;


    if (id) {

      if (

        displayedIdsRef.current.has(id)

      ) {

        return;

      }


      displayedIdsRef.current.add(id);

    }


    const messageId =

      id ||

      `message-${++messageCounterRef.current}`;


    setMessages(previous => [

      ...previous,

      {

        id: messageId,

        role,

        text,

        timestamp:

          new Date().toLocaleTimeString()

      }

    ]);

  };


  // ============================================
  // REMOVE AUDIO ELEMENTS
  // ============================================

  const clearAudio = () => {

    audioElementsRef.current.forEach(

      element => {

        element.pause();

        element.srcObject = null;

        element.remove();

      }

    );


    audioElementsRef.current = [];

  };


  // ============================================
  // CLEAR VOICE REQUEST TIMER
  // ============================================

  const clearVoiceTimer = () => {

    if (voiceTimeoutRef.current !== null) {

      clearTimeout(

        voiceTimeoutRef.current

      );

      voiceTimeoutRef.current = null;

    }

  };


  // ============================================
  // RESET VOICE SWITCH STATE
  // ============================================

  const resetVoiceSwitch = () => {

    clearVoiceTimer();


    voiceChangingRef.current = false;

    pendingVoiceRef.current = null;


    setVoiceChanging(false);

    setPendingVoice(null);

    setVoiceNotice("");

  };


  // ============================================
  // HANDLE BACKEND VOICE CONFIRMATION
  // ============================================

  const handleVoiceResult = (

    result,

    room

  ) => {

    if (

      roomRef.current !== room ||

      !activeRef.current

    ) {

      return;

    }


    const pending = pendingVoiceRef.current;


    // Ignore confirmations belonging to older
    // manual requests.

    if (

      pending &&

      result.request_id !== pending.requestId

    ) {

      return;

    }


    // Ignore unrequested confirmations.
    // This prevents unrelated or delayed messages
    // from changing the displayed selection.

    if (!pending) {

      return;

    }


    clearVoiceTimer();


    voiceChangingRef.current = false;

    pendingVoiceRef.current = null;


    setVoiceChanging(false);

    setPendingVoice(null);


    if (result.success === true) {

      const rawConfirmedVoice = String(

        result.voice || ""

      ).trim().toLowerCase();


      // Accept only the two actual voice identifiers.

      if (

        !["voice_1", "voice_2"].includes(

          rawConfirmedVoice

        )

      ) {

        setVoiceNotice("");


        setError(

          "Aria returned an invalid voice confirmation."

        );


        return;

      }


      const confirmedVoice = rawConfirmedVoice;


      if (

        confirmedVoice !== pending.voice

      ) {

        setVoiceNotice("");


        setError(

          "Aria confirmed a different voice than the one requested."

        );


        return;

      }


      updateCurrentVoice(confirmedVoice);


      setError("");


      setVoiceNotice(

        `${getVoiceName(confirmedVoice)} is active.`

      );


    } else {

      setVoiceNotice("");


      setError(

        result.message ||

        "Aria could not change the voice."

      );

    }

  };


  // ============================================
  // START REAL CALL
  // ============================================

  const startCall = async () => {

    if (backendState !== "ready") {
      setError("ARIA is still preparing. Please wait and try again.");
      return;
    }

    if (

      roomRef.current ||

      connectingRef.current

    ) {

      return;

    }


    connectingRef.current = true;


    const generation =

      ++generationRef.current;


    let room = null;

    const requestController = new AbortController();
    callRequestControllerRef.current = requestController;


    setConnecting(true);

    setError("");

    setStatus("Connecting");

    setDuration(0);

    setResponseTime(null);

    setMuted(false);

    setSpeaking(false);

    setMessages([]);


    resetVoiceSwitch();


    activeRef.current = false;

    mutedRef.current = false;

    speakingRef.current = false;


    typedMessagesRef.current = [];

    displayedIdsRef.current.clear();


    requestTimeRef.current = null;

    startTimeRef.current = null;


    try {


      // ======================================
      // STEP 1: GET TOKEN FROM FLASK
      // ======================================

      const response = await fetchWithRetry(
        TOKEN_API,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            voice: voiceRef.current,
            language
          })
        },
        {
          signal: requestController.signal,
          attempts: 3,
          timeoutMs: 12000,
          delayMs: 1500,
          // Do not automatically repeat a POST after an ambiguous
          // network failure; the server may already have created a room.
          retryNetworkErrors: false,
          onRetry: () => {
            if (generation === generationRef.current) {
              setStatus("Retrying connection");
            }
          }
        }
      );


      const data = await response.json();


      if (

        !response.ok ||

        data.success === false

      ) {

        throw new Error(

          data.error ||

          "Unable to obtain LiveKit token."

        );

      }


      if (!data.token || !data.url) {

        throw new Error(

          "Backend did not return a token and URL."

        );

      }


      if (

        generation !== generationRef.current

      ) {

        return;

      }


      // ======================================
      // STEP 2: APPLY APPROVED SETTINGS
      // ======================================

      if (data.voice) {

        updateCurrentVoice(data.voice);

      }


      if (data.language) {

        setLanguage(

          normalizeLanguage(data.language)

        );

      }


      if (

        typeof data.allow_voice_change === "boolean"

      ) {

        setAllowVoiceChange(

          data.allow_voice_change

        );

      }


      // ======================================
      // STEP 3: CREATE LIVEKIT ROOM
      // ======================================

      room = new Room({

        adaptiveStream: true,

        dynacast: true

      });


      roomRef.current = room;


      // ======================================
      // STEP 4: RECEIVE ARIA AUDIO
      // ======================================

      room.on(

        RoomEvent.TrackSubscribed,

        track => {

          if (

            generation !== generationRef.current ||

            track.kind !== Track.Kind.Audio

          ) {

            return;

          }


          const audioElement = track.attach();


          audioElement.autoplay = true;


          audioElementsRef.current.push(

            audioElement

          );


          document.body.appendChild(

            audioElement

          );


          audioElement.play().catch(err => {

            console.warn(

              "Audio playback:",

              err.message

            );

          });

        }

      );


      room.on(

        RoomEvent.TrackUnsubscribed,

        track => {

          track.detach().forEach(

            element => {

              element.pause();

              element.srcObject = null;

              element.remove();


              audioElementsRef.current =

                audioElementsRef.current.filter(

                  item => item !== element

                );

            }

          );

        }

      );


      // ======================================
      // STEP 5: LIVE TRANSCRIPTION
      // ======================================

      room.registerTextStreamHandler(

        "lk.transcription",

        async (reader, participantInfo) => {

          try {

            const text = await reader.readAll();


            if (

              generation !== generationRef.current ||

              !text?.trim()

            ) {

              return;

            }


            const identity =

              participantInfo?.identity || "";


            const isCustomer =

              identity ===

                room.localParticipant.identity ||

              identity.startsWith("customer-");


            const role = isCustomer

              ? "user"

              : "assistant";


            // Prevent duplicate typed messages.

            if (role === "user") {

              const normalized =

                normalizeText(text);


              typedMessagesRef.current =

                typedMessagesRef.current.filter(

                  item =>

                    Date.now() - item.time < 15000

                );


              const duplicateIndex =

                typedMessagesRef.current.findIndex(

                  item => item.text === normalized

                );


              if (duplicateIndex !== -1) {

                typedMessagesRef.current.splice(

                  duplicateIndex,

                  1

                );


                return;

              }

            }


            const transcriptId = reader.info?.id

              ? `transcript-${reader.info.id}`

              : null;


            addMessage(

              role,

              text,

              transcriptId

            );


            // Approximate response measurement.

            if (role === "user") {

              requestTimeRef.current =

                performance.now();

            }


            if (

              role === "assistant" &&

              requestTimeRef.current !== null

            ) {

              const elapsed =

                performance.now() -

                requestTimeRef.current;


              setResponseTime(

                Math.round(elapsed)

              );


              requestTimeRef.current = null;

            }


          } catch (err) {

            console.error(

              "Transcription error:",

              err

            );

          }

        }

      );


      // ======================================
      // STEP 6: VOICE SWITCH CONFIRMATION
      // ======================================

      room.registerTextStreamHandler(

        VOICE_RESULT_TOPIC,

        async (reader, participantInfo) => {

          try {

            const raw = await reader.readAll();


            if (

              generation !== generationRef.current ||

              roomRef.current !== room

            ) {

              return;

            }


            // Ignore the customer's own messages.

            if (

              participantInfo?.identity ===

              room.localParticipant.identity

            ) {

              return;

            }


            const result = JSON.parse(raw);


            handleVoiceResult(

              result,

              room

            );


          } catch (err) {

            console.error(

              "Voice confirmation error:",

              err

            );

          }

        }

      );


      // ======================================
      // STEP 7: SPEAKING INDICATOR
      // ======================================

      room.on(

        RoomEvent.ActiveSpeakersChanged,

        speakers => {

          if (

            generation !== generationRef.current

          ) {

            return;

          }


          const ariaSpeaking = speakers.some(

            participant =>

              participant.identity !==

              room.localParticipant.identity

          );


          speakingRef.current = ariaSpeaking;


          setSpeaking(ariaSpeaking);


          setStatus(

            ariaSpeaking

              ? "Aria is speaking"

              : mutedRef.current

              ? "Microphone muted"

              : "Listening"

          );

        }

      );


      // ======================================
      // STEP 8: UNEXPECTED DISCONNECTION
      // ======================================

      room.on(

        RoomEvent.Disconnected,

        () => {

          if (

            generation !== generationRef.current ||

            roomRef.current !== room

          ) {

            return;

          }


          generationRef.current += 1;


          roomRef.current = null;

          connectingRef.current = false;

          activeRef.current = false;

          mutedRef.current = false;

          speakingRef.current = false;

          sendingRef.current = false;


          clearAudio();

          resetVoiceSwitch();


          startTimeRef.current = null;

          requestTimeRef.current = null;


          setActive(false);

          setConnecting(false);

          setSpeaking(false);

          setMuted(false);

          setSending(false);

          setStatus("Call ended");

        }

      );


      // ======================================
      // STEP 9: CONNECT TO LIVEKIT
      // ======================================

      await room.connect(

        data.url,

        data.token

      );


      if (

        generation !== generationRef.current

      ) {

        await room.disconnect();

        return;

      }


      // ======================================
      // STEP 10: ENABLE MICROPHONE
      // ======================================

      await room.localParticipant

        .setMicrophoneEnabled(true);


      if (

        generation !== generationRef.current

      ) {

        await room.disconnect();

        return;

      }


      startTimeRef.current = Date.now();

      activeRef.current = true;


      setActive(true);

      setConnecting(false);

      setStatus("Listening");


      setVoiceNotice(

        `${getVoiceName(voiceRef.current)} is active.`

      );


    } catch (err) {

      if (room) {

        room.removeAllListeners();


        try {

          await room.disconnect();

        } catch (_) {

          // Ignore cleanup errors.

        }

      }


      if (

        generation === generationRef.current

      ) {

        roomRef.current = null;

        activeRef.current = false;


        clearAudio();

        resetVoiceSwitch();


        setActive(false);

        setConnecting(false);

        setStatus("Connection failed");


        setError(

          err.name === "NotAllowedError"

            ? "Microphone permission was denied. Please allow microphone access."

            : err.message ||

              "Unable to connect to Aria."

        );

      }


    } finally {

      if (callRequestControllerRef.current === requestController) {
        callRequestControllerRef.current = null;
      }

      if (

        generation === generationRef.current

      ) {

        connectingRef.current = false;

        setConnecting(false);

      }

    }

  };


  // ============================================
  // END REAL CALL
  // ============================================

  const endCall = async () => {

    generationRef.current += 1;

    callRequestControllerRef.current?.abort();
    callRequestControllerRef.current = null;


    const room = roomRef.current;


    roomRef.current = null;

    connectingRef.current = false;

    activeRef.current = false;

    mutedRef.current = false;

    speakingRef.current = false;

    sendingRef.current = false;


    clearAudio();

    resetVoiceSwitch();


    startTimeRef.current = null;

    requestTimeRef.current = null;


    setActive(false);

    setConnecting(false);

    setMuted(false);

    setSpeaking(false);

    setSending(false);

    setStatus("Call ended");


    if (room) {

      room.removeAllListeners();


      try {

        await room.disconnect();

      } catch (err) {

        console.warn(

          "Disconnect error:",

          err.message

        );

      }

    }

  };


  // ============================================
  // MUTE / UNMUTE MICROPHONE
  // ============================================

  const toggleMicrophone = async () => {

    const room = roomRef.current;


    if (!room || !activeRef.current) {

      return;

    }


    try {

      const newMuted = !mutedRef.current;


      await room.localParticipant

        .setMicrophoneEnabled(!newMuted);


      if (roomRef.current !== room) {

        return;

      }


      mutedRef.current = newMuted;


      setMuted(newMuted);


      setStatus(

        newMuted

          ? "Microphone muted"

          : speakingRef.current

          ? "Aria is speaking"

          : "Listening"

      );


    } catch (err) {

      setError(

        "Unable to change microphone status: " +

        err.message

      );

    }

  };


  // ============================================
  // SEND REAL TEXT MESSAGE
  // ============================================

  const sendMessage = async () => {

    const text = message.trim();


    if (!text || sendingRef.current) {

      return;

    }


    const room = roomRef.current;


    if (!room || !activeRef.current) {

      setError(

        "Start a call before sending a message."

      );


      return;

    }


    const generation = generationRef.current;


    const typedMessage = {

      text: normalizeText(text),

      time: Date.now()

    };


    sendingRef.current = true;

    setSending(true);


    typedMessagesRef.current.push(

      typedMessage

    );


    requestTimeRef.current = performance.now();


    try {

      await room.localParticipant.sendText(

        text,

        {

          topic: "lk.chat"

        }

      );


      if (

        generation !== generationRef.current

      ) {

        return;

      }


      addMessage(

        "user",

        text,

        `typed-${++messageCounterRef.current}`

      );


      setMessage(current =>

        current === text ? "" : current

      );


      setError("");


    } catch (err) {

      typedMessagesRef.current =

        typedMessagesRef.current.filter(

          item => item !== typedMessage

        );


      requestTimeRef.current = null;


      if (

        generation === generationRef.current

      ) {

        setError(

          "Unable to send message: " +

          err.message

        );

      }


    } finally {

      if (

        generation === generationRef.current

      ) {

        sendingRef.current = false;

        setSending(false);

      }

    }

  };


  // ============================================
  // CHANGE ARIA'S VOICE
  // BEFORE OR DURING CALL
  // ============================================

  const changeVoice = async selectedVoice => {

    const requestedVoice =

      normalizeVoice(selectedVoice);


    if (!allowVoiceChange) {

      setError(

        "Voice customization is disabled by the manager."

      );


      return;

    }


    if (connectingRef.current) {

      setError(

        "Please wait until the call connects."

      );


      return;

    }


    if (voiceChangingRef.current) {

      return;

    }


    if (

      requestedVoice === voiceRef.current

    ) {

      return;

    }


    // --------------------------------------
    // BEFORE CALL
    // Save the customer's voice preference.
    // --------------------------------------

    if (!activeRef.current) {

      updateCurrentVoice(requestedVoice);


      setError("");


      setVoiceNotice(

        `${getVoiceName(requestedVoice)} selected for your next call.`

      );


      return;

    }


    // --------------------------------------
    // DURING CALL
    // Keep the existing LiveKit session.
    // --------------------------------------

    const room = roomRef.current;


    if (!room) {

      setError(

        "Voice session is unavailable."

      );


      return;

    }


    const generation = generationRef.current;


    const requestId =

      `voice-${Date.now()}-${++voiceRequestCounterRef.current}`;


    const pending = {

      requestId,

      voice: requestedVoice

    };


    pendingVoiceRef.current = pending;

    voiceChangingRef.current = true;


    setVoiceChanging(true);

    setPendingVoice(requestedVoice);


    setVoiceNotice(

      `Switching to ${getVoiceName(requestedVoice)}...`

    );


    setError("");


    // --------------------------------------
    // VOICE SWITCH TIMEOUT
    // --------------------------------------

    voiceTimeoutRef.current = setTimeout(

      () => {

        if (

          generation !== generationRef.current ||

          pendingVoiceRef.current !== pending

        ) {

          return;

        }


        pendingVoiceRef.current = null;

        voiceChangingRef.current = false;

        voiceTimeoutRef.current = null;


        setVoiceChanging(false);

        setPendingVoice(null);

        setVoiceNotice("");


        setError(

          "Voice change was not confirmed. Your current selection is unchanged."

        );

      },

      VOICE_TIMEOUT

    );


    try {

      // Send only the control request.
      //
      // No new room.
      // No new call.
      // No transcript reset.

      await room.localParticipant.sendText(

        JSON.stringify({

          action: "change_voice",

          voice: requestedVoice,

          request_id: requestId

        }),

        {

          topic: VOICE_REQUEST_TOPIC

        }

      );


    } catch (err) {

      if (

        generation !== generationRef.current ||

        pendingVoiceRef.current !== pending

      ) {

        return;

      }


      clearVoiceTimer();


      pendingVoiceRef.current = null;

      voiceChangingRef.current = false;


      setVoiceChanging(false);

      setPendingVoice(null);

      setVoiceNotice("");


      setError(

        "Unable to request voice change: " +

        err.message

      );

    }

  };


  // ============================================
  // CHANGE LANGUAGE
  // ============================================

  const changeLanguage = selectedLanguage => {

    if (languageLocked) {

      setError(

        "Language is controlled by the manager."

      );


      return;

    }


    if (active || connecting) {

      setError(

        "End the current call before changing the language."

      );


      return;

    }


    setLanguage(selectedLanguage);

    setError("");

  };


  // ============================================
  // RESET CONVERSATION
  // ============================================

  const resetChat = async () => {

    await endCall();


    setMessages([]);

    setMessage("");


    updateCurrentVoice(

      managerDefaultsRef.current.voice

    );


    setLanguage(

      managerDefaultsRef.current.language

    );


    setDuration(0);

    setResponseTime(null);

    setError("");

    setStatus("Ready");


    resetVoiceSwitch();


    typedMessagesRef.current = [];

    displayedIdsRef.current.clear();

  };


  // ============================================
  // CLEAN UP WHEN LEAVING PAGE
  // ============================================

  useEffect(() => {

    return () => {

      generationRef.current += 1;

      callRequestControllerRef.current?.abort();
      callRequestControllerRef.current = null;


      connectingRef.current = false;

      activeRef.current = false;

      sendingRef.current = false;


      voiceChangingRef.current = false;

      pendingVoiceRef.current = null;


      if (voiceTimeoutRef.current !== null) {

        clearTimeout(

          voiceTimeoutRef.current

        );


        voiceTimeoutRef.current = null;

      }


      const room = roomRef.current;


      roomRef.current = null;


      audioElementsRef.current.forEach(

        element => {

          element.pause();

          element.srcObject = null;

          element.remove();

        }

      );


      audioElementsRef.current = [];


      if (room) {

        room.removeAllListeners();


        room.disconnect().catch(err => {

          console.warn(

            "Cleanup error:",

            err.message

          );

        });

      }

    };

  }, []);


  // ============================================
  // CUSTOMER INTERFACE
  // ============================================

  return (

    <div className="customer-page">


      {/* ================================== */}

      {/* PAGE HEADER */}

      {/* ================================== */}


      <div className="page-title">

        <div>

          <h1>Customer Support</h1>

          <p>

            Experience intelligent voice support

            with Aria.

          </p>

        </div>


        <button

          className="secondary-btn"

          onClick={resetChat}

        >

          <RotateCcw size={17} />

          Reset

        </button>

      </div>


      <div className="customer-grid">


        {/* ================================== */}

        {/* VOICE ASSISTANT */}

        {/* ================================== */}


        <div className="page-card assistant-card">


          <div className="assistant-top">

            <div className="assistant-brand">


              <div className="assistant-icon">

                <Sparkles size={24} />

              </div>


              <div>

                <h2>Aria</h2>

                <p>Aura Skincare Assistant</p>

              </div>

            </div>


            <span

              className={`status-pill ${

                active ? "online" : ""

              }`}

            >

              <span></span>

              {status}

            </span>

          </div>


          {/* ================================== */}

          {/* VOICE ORB */}

          {/* ================================== */}


          <div className="voice-visual">


            <div

              className={`voice-orb ${

                active ? "listening" : ""

              } ${

                speaking ? "speaking" : ""

              }`}

            >

              {active ? (

                <AudioLines size={58} />

              ) : (

                <Mic size={52} />

              )}

            </div>


            <h2>

              {connecting

                ? "Connecting to Aria..."

                : speaking

                ? "Aria is speaking"

                : active

                ? "Call in progress"

                : backendState === "checking"
                ? "Preparing Aria..."
                : backendState === "failed"
                ? "Aria is temporarily unavailable"
                : "Talk to Aria"}

            </h2>


            <p>

              {connecting

                ? "Preparing your voice session."

                : muted

                ? "Your microphone is muted."

                : active

                ? "Speak naturally. Aria is listening."

                : backendState === "checking"
                ? backendStage === "verifying"
                  ? "Verifying order service..."
                  : "Connecting to backend..."
                : backendState === "failed"
                ? "The server or order service did not respond correctly. Please retry."
                : "Start a voice conversation or type your question."}

            </p>


            {(active || duration > 0) && (

              <div

                style={{

                  marginTop: "12px",

                  fontSize: "22px",

                  fontWeight: "600"

                }}

              >

                {formatTime(duration)}

              </div>

            )}


            {responseTime !== null && (

              <div className="response-time">

                Approx. response:

                {" "}

                {responseTime} ms

              </div>

            )}

          </div>


          {/* ================================== */}

          {/* CALL CONTROLS */}

          {/* ================================== */}


          <div className="call-buttons">


            {!active && !connecting ? (

              <button

                className="primary-btn call-btn"

                onClick={startCall}

                disabled={backendState !== "ready"}

              >

                <Phone size={20} />

                Start call

              </button>

            ) : (

              <button

                className="end-btn call-btn"

                onClick={endCall}

              >

                <PhoneOff size={20} />

                {connecting

                  ? "Cancel connection"

                  : "End call"}

              </button>

            )}


            {active && (

              <button

                className="secondary-btn"

                onClick={toggleMicrophone}

                title={

                  muted

                    ? "Unmute microphone"

                    : "Mute microphone"

                }

              >

                {muted ? (

                  <MicOff size={20} />

                ) : (

                  <Mic size={20} />

                )}


                {muted ? "Unmute" : "Mute"}

              </button>

            )}

          </div>


          {/* ================================== */}

          {/* CONNECTION INFORMATION */}

          {/* ================================== */}


          <div className="demo-note" role="status" aria-live="polite">

            {active

              ? "LiveKit voice session connected"

              : connecting

              ? "Establishing secure connection..."

              : backendState === "checking"
              ? `${backendStage === "verifying" ? "Verifying order service..." : "Connecting to backend..."}${backendRetryCount ? ` (Retry ${backendRetryCount})` : ""}`
              : backendState === "failed"
              ? "ARIA could not verify the backend and order service."
              : "Ready to start"}

          </div>

          {backendState === "failed" && !active && !connecting && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setBackendRetryKey(value => value + 1)}
              style={{ marginTop: "12px" }}
            >
              <RotateCcw size={18} />
              Retry connection
            </button>
          )}


          {/* ================================== */}

          {/* ERROR MESSAGE */}

          {/* ================================== */}


          {error && (

            <div

              role="alert"

              style={{

                marginTop: "15px",

                padding: "12px",

                borderRadius: "10px",

                background: "#fef2f2",

                color: "#dc2626",

                fontSize: "13px"

              }}

            >

              {error}

            </div>

          )}

        </div>


        {/* ================================== */}

        {/* LIVE CONVERSATION */}

        {/* ================================== */}


        <div className="page-card conversation-card">


          <div className="conversation-header">

            <div>

              <h2>Live Conversation</h2>

              <p>

                Your conversation with Aria

              </p>

            </div>


            <Keyboard size={21} />

          </div>


          <div className="chat-area">


            {messages.length === 0 && (

              <div

                style={{

                  textAlign: "center",

                  opacity: 0.65,

                  padding: "30px 10px",

                  fontSize: "14px"

                }}

              >

                <MessagePlaceholder />


                <p>

                  Your real conversation will

                  appear here.

                </p>

              </div>

            )}


            {messages.map(item => (

              <div

                key={item.id}

                className={`message ${item.role}`}

              >

                {item.role === "assistant" && (

                  <div className="message-avatar">

                    A

                  </div>

                )}


                <div className="message-bubble">

                  <span>{item.text}</span>

                </div>

              </div>

            ))}


            {speaking && (

              <div className="aria-speaking-indicator">

                <Sparkles size={15} />

                Aria is speaking...

              </div>

            )}


            <div ref={messagesEndRef} />

          </div>


          {/* ================================== */}

          {/* TEXT INPUT */}

          {/* ================================== */}


          <div className="chat-input">


            <input

              placeholder={

                active

                  ? "Type your message..."

                  : "Start a call to type..."

              }

              value={message}

              disabled={!active}

              onChange={event =>

                setMessage(event.target.value)

              }

              onKeyDown={event => {

                if (

                  event.key === "Enter" &&

                  !event.nativeEvent.isComposing

                ) {

                  event.preventDefault();

                  sendMessage();

                }

              }}

            />


            <button

              className="send-btn"

              onClick={sendMessage}

              disabled={

                !active ||

                sending ||

                !message.trim()

              }

              aria-label="Send message"

            >

              <Send size={20} />

            </button>

          </div>

        </div>


        {/* ================================== */}

        {/* VOICE PREFERENCES */}

        {/* ================================== */}


        <div className="page-card preferences-card">


          <h2>Voice Preferences</h2>

          <p>Customize your conversation.</p>


          {/* ================================== */}

          {/* CURRENT ARIA VOICE */}

          {/* ================================== */}


          <div

            style={{

              display: "flex",

              alignItems: "center",

              gap: "10px",

              marginTop: "16px",

              padding: "12px",

              borderRadius: "12px",

              background:

                "rgba(139, 92, 246, 0.08)"

            }}

          >

            <Volume2

              size={20}

              color="#8b5cf6"

            />


            <div>

              <strong

                style={{

                  fontSize: "14px"

                }}

              >

                Current voice:

                {" "}

                {getVoiceName(voice)}

              </strong>


              <p

                style={{

                  fontSize: "12px",

                  marginTop: "3px",

                  opacity: 0.7

                }}

              >

                {active

                  ? "Current session preference"

                  : "Voice for your next call"}

              </p>

            </div>

          </div>


          {/* ================================== */}

          {/* ARIA VOICE SELECTION */}

          {/* ================================== */}


          <div className="preference-group">


            <label>

              Choose Aria's voice

            </label>


            <div className="voice-options">


              {VOICES.map(item => (

                <button

                  type="button"

                  key={item.value}

                  className={`voice-option ${

                    voice === item.value

                      ? "selected"

                      : ""

                  }`}

                  aria-pressed={

                    voice === item.value

                  }

                  disabled={

                    connecting ||

                    voiceChanging ||

                    !allowVoiceChange ||

                    !settingsReady

                  }

                  onClick={() =>

                    changeVoice(item.value)

                  }

                >

                  <div className="voice-option-icon">

                    <Volume2 size={20} />

                  </div>


                  <span>

                    {voiceChanging &&

                    pendingVoice === item.value

                      ? "Switching..."

                      : item.label}

                  </span>


                  {voice === item.value && (

                    <span className="voice-check">

                      ✓

                    </span>

                  )}

                </button>

              ))}

            </div>


            {/* Voice descriptions */}

            <p

              style={{

                fontSize: "12px",

                marginTop: "10px",

                opacity: 0.7,

                lineHeight: "1.5"

              }}

            >

              Voice 1 is Aria's primary voice.

              Voice 2 is her alternative voice.

            </p>


            {/* ================================== */}

            {/* VOICE SWITCH STATUS */}

            {/* ================================== */}


            {voiceNotice && (

              <p

                role="status"

                style={{

                  fontSize: "12px",

                  marginTop: "10px",

                  color: "#8b5cf6",

                  lineHeight: "1.5"

                }}

              >

                {voiceNotice}

              </p>

            )}


            {voiceChanging && (

              <p

                style={{

                  fontSize: "12px",

                  marginTop: "6px",

                  opacity: 0.7

                }}

              >

                Your conversation stays connected.

              </p>

            )}


            {!allowVoiceChange && (

              <p

                style={{

                  fontSize: "12px",

                  marginTop: "8px",

                  opacity: 0.7

                }}

              >

                Voice customization is disabled

                by the manager.

              </p>

            )}

          </div>


          {/* ================================== */}

          {/* LANGUAGE */}

          {/* ================================== */}


          <div className="preference-group">


            <label>Language</label>


            <select

              value={language}

              disabled={

                active ||

                connecting ||

                languageLocked ||

                !settingsReady

              }

              onChange={event =>

                changeLanguage(event.target.value)

              }

            >

              {LANGUAGES.map(item => (

                <option

                  key={item.value}

                  value={item.value}

                >

                  {item.label}

                </option>

              ))}

            </select>


            {languageLocked && (

              <p

                style={{

                  fontSize: "12px",

                  marginTop: "8px",

                  opacity: 0.7

                }}

              >

                Language is set by the manager.

              </p>

            )}

          </div>


          {/* ================================== */}

          {/* SMART VOICE SWITCHING */}

          {/* ================================== */}


          <div className="feature-highlight">


            <Sparkles size={21} />


            <div>


              <strong>

                Smart Voice Switching

              </strong>


              <p>

                {!allowVoiceChange

                  ? "Voice customization is controlled by the manager."

                  : voiceChanging

                  ? "Applying your new voice without ending the conversation."

                  : active

                  ? "Switch between Aria's voices during your conversation."

                  : "Choose Aria's voice before or during your conversation."}

              </p>

            </div>

          </div>

        </div>


        {/* ================================== */}

        {/* QUICK ACTIONS */}

        {/* ================================== */}


        <div className="page-card quick-card">


          <h2>How can we help?</h2>


          <p>Try one of these questions.</p>


          <div className="quick-actions">


            {[

              "Track my order",

              "Cancel my order",

              "Switch to Voice 2",

              "Talk to a human agent"

            ].map(item => (

              <button

                key={item}

                onClick={() => {

                  setMessage(item);


                  if (!active) {

                    setError(

                      "Start a call to send this request."

                    );

                  }

                }}

              >

                <span>{item}</span>

                <span>→</span>

              </button>

            ))}

          </div>

        </div>


      </div>

    </div>

  );

}