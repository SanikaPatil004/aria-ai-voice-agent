import { API_ENDPOINTS } from "./config";
import { useEffect, useRef, useState } from "react";

import {
  Settings,
  Save,
  RotateCcw,
  Languages,
  AudioLines,
  Gauge,
  MessageSquare,
  FileText,
  ShieldCheck,
  CheckCircle
} from "lucide-react";


// ==========================================
// DEFAULT MANAGER SETTINGS
// ==========================================

const defaultSettings = {

  language: "auto",

  voice: "voice_1",

  speed: 1,

  tone: "friendly",

  responseLength: "short",

  instructions:

    "Be helpful, polite and professional. Never reveal customer information before verification. Ask for confirmation before cancelling an order.",

  allowVoiceChange: true

};


// ==========================================
// AVAILABLE LANGUAGES
// ==========================================

const languages = [

  {
    value: "auto",
    label: "Auto Detect"
  },

  {
    value: "english",
    label: "English"
  },

  {
    value: "hindi",
    label: "Hindi"
  },

  {
    value: "hinglish",
    label: "Hinglish"
  }

];


// ==========================================
// AVAILABLE ARIA VOICES
// ==========================================

const voices = [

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


// ==========================================
// CONVERSATION TONES
// ==========================================

const tones = [

  {
    value: "friendly",
    label: "Friendly"
  },

  {
    value: "professional",
    label: "Professional"
  },

  {
    value: "empathetic",
    label: "Empathetic"
  }

];


// ==========================================
// RESPONSE LENGTH OPTIONS
// ==========================================

const lengths = [

  {
    value: "short",
    label: "Short"
  },

  {
    value: "detailed",
    label: "Detailed"
  }

];


// ==========================================
// NORMALIZE VOICE
// ==========================================

function normalizeVoice(value) {

  const voice = String(

    value ?? "voice_1"

  ).trim().toLowerCase();


  const aliases = {

    // Primary Aria voice.

    "voice_1": "voice_1",

    "voice 1": "voice_1",

    "voice1": "voice_1",

    "voice one": "voice_1",

    "primary": "voice_1",

    "primary voice": "voice_1",

    "aria": "voice_1",

    "aria voice 1": "voice_1",

    "aria - voice 1": "voice_1",

    // Backward compatibility with
    // the original primary voice.

    "female": "voice_1",


    // Alternative Aria voice.

    "voice_2": "voice_2",

    "voice 2": "voice_2",

    "voice2": "voice_2",

    "voice two": "voice_2",

    "alternative": "voice_2",

    "alternative voice": "voice_2",

    "other voice": "voice_2",

    "aria voice 2": "voice_2",

    "aria - voice 2": "voice_2"

  };


  // Unknown or outdated values
  // safely use the primary voice.

  return aliases[voice] ?? "voice_1";

}


// ==========================================
// NORMALIZE COMPLETE SETTINGS
// ==========================================

function normalizeSettings(data = {}) {

  const raw = data.settings || data;


  // --------------------------------------
  // Language
  // --------------------------------------

  const rawLanguage = String(

    raw.default_language ??

    raw.language ??

    "auto"

  ).trim().toLowerCase();


  const languageAliases = {

    "auto detect": "auto",

    "auto-detect": "auto",

    automatic: "auto",

    en: "english",

    hi: "hindi"

  };


  const language =

    languageAliases[rawLanguage] ??

    rawLanguage;


  // --------------------------------------
  // Aria voice
  // --------------------------------------

  const voice = normalizeVoice(

    raw.default_voice ??

    raw.voice ??

    "voice_1"

  );


  // --------------------------------------
  // Conversation tone
  // --------------------------------------

  const tone = String(

    raw.tone ?? "friendly"

  ).trim().toLowerCase();


  // --------------------------------------
  // Response length
  // --------------------------------------

  const responseLength = String(

    raw.response_length ??

    raw.responseLength ??

    "short"

  ).trim().toLowerCase();


  // --------------------------------------
  // Speaking speed
  // --------------------------------------

  const rawSpeed = Number(raw.speed);


  // --------------------------------------
  // Voice switching permission
  // --------------------------------------

  const permission =

    raw.allow_voice_change ??

    raw.allowVoiceChange ??

    true;


  const normalizedPermission = String(

    permission

  ).trim().toLowerCase();


  // --------------------------------------
  // Return compatible frontend settings
  // --------------------------------------

  return {

    language: languages.some(

      (item) => item.value === language

    )

      ? language

      : "auto",


    voice,


    speed: Number.isFinite(rawSpeed)

      ? Math.max(

          0.7,

          Math.min(1.3, rawSpeed)

        )

      : 1,


    tone: tones.some(

      (item) => item.value === tone

    )

      ? tone

      : "friendly",


    responseLength: lengths.some(

      (item) =>

        item.value === responseLength

    )

      ? responseLength

      : "short",


    instructions: String(

      raw.custom_instructions ??

      raw.instructions ??

      defaultSettings.instructions

    ),


    allowVoiceChange:

      permission === true ||

      permission === 1 ||

      normalizedPermission === "true" ||

      normalizedPermission === "1" ||

      normalizedPermission === "yes"

  };

}


// ==========================================
// MANAGER PAGE
// ==========================================

export default function ManagerPage() {


  // --------------------------------------
  // Settings state
  // --------------------------------------

  const [settings, setSettings] = useState(

    defaultSettings

  );


  // --------------------------------------
  // API and UI states
  // --------------------------------------

  const [saved, setSaved] = useState(false);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [resetting, setResetting] = useState(false);

  const [error, setError] = useState("");

  const [dirty, setDirty] = useState(false);


  // Track edits while saving.

  const editVersion = useRef(0);


  const busy = saving || resetting;


  // ======================================
  // LOAD SETTINGS FROM POSTGRESQL
  // ======================================

  useEffect(() => {

    const controller = new AbortController();


    const loadSettings = async () => {

      try {

        setLoading(true);

        setError("");


        const response = await fetch(

          API_ENDPOINTS.settings,

          {
            signal: controller.signal
          }

        );


        if (!response.ok) {

          throw new Error(

            "Unable to load manager settings"

          );

        }


        const data = await response.json();


        if (data.success === false) {

          throw new Error(

            data.error ||

            "Unable to load settings"

          );

        }


        setSettings(

          normalizeSettings(data)

        );


        setDirty(false);


      } catch (error) {

        if (error.name === "AbortError") {

          return;

        }


        setError(

          "Backend is unavailable. Showing default settings."

        );


      } finally {

        if (!controller.signal.aborted) {

          setLoading(false);

        }

      }

    };


    loadSettings();


    return () => {

      controller.abort();

    };

  }, []);


  // ======================================
  // UPDATE INDIVIDUAL SETTINGS
  // ======================================

  const updateSetting = (key, value) => {

    editVersion.current += 1;


    setSettings((previous) => ({

      ...previous,

      [key]: value

    }));


    setDirty(true);

    setSaved(false);

    setError("");

  };


  // ======================================
  // SAVE SETTINGS TO POSTGRESQL
  // ======================================

  const saveSettings = async () => {

    if (busy || loading) {

      return;

    }


    const versionAtSave = editVersion.current;


    try {

      setSaving(true);

      setError("");

      setSaved(false);


      const response = await fetch(

        API_ENDPOINTS.settings,

        {

          method: "PUT",


          headers: {

            "Content-Type": "application/json"

          },


          body: JSON.stringify({

            language: settings.language,

            voice: settings.voice,

            speed: Number(settings.speed),

            tone: settings.tone,

            response_length:

              settings.responseLength,

            instructions:

              settings.instructions,

            allow_voice_change:

              settings.allowVoiceChange

          })

        }

      );


      const data = await response.json();


      if (

        !response.ok ||

        data.success === false

      ) {

        throw new Error(

          data.error ||

          data.message ||

          "Unable to save settings"

        );

      }


      // Preserve changes made while
      // the save request was running.

      if (

        editVersion.current ===

        versionAtSave

      ) {

        if (data.settings) {

          setSettings(

            normalizeSettings(

              data.settings

            )

          );

        }


        setDirty(false);

        setSaved(true);

      }


    } catch (error) {

      setSaved(false);


      setError(

        error.message ||

        "Settings could not be saved to PostgreSQL."

      );


    } finally {

      setSaving(false);

    }

  };


  // ======================================
  // RESET SETTINGS IN POSTGRESQL
  // ======================================

  const resetSettings = async () => {

    if (busy || loading) {

      return;

    }


    const confirmed = window.confirm(

      "Reset all manager settings to their default values?"

    );


    if (!confirmed) {

      return;

    }


    try {

      setResetting(true);

      setError("");

      setSaved(false);


      const response = await fetch(

        API_ENDPOINTS.resetSettings,

        {

          method: "POST"

        }

      );


      const data = await response.json();


      if (

        !response.ok ||

        data.success === false

      ) {

        throw new Error(

          data.error ||

          data.message ||

          "Unable to reset settings"

        );

      }


      const result = data.settings || data;


      setSettings(

        normalizeSettings(result)

      );


      editVersion.current += 1;


      setDirty(false);

      setSaved(false);


    } catch (error) {

      setError(

        error.message ||

        "Settings could not be reset."

      );


    } finally {

      setResetting(false);

    }

  };


  // ======================================
  // MANAGER DASHBOARD UI
  // ======================================

  return (

    <div className="manager-page">


      {/* ================================== */}

      {/* PAGE TITLE */}

      {/* ================================== */}


      <div className="page-title">

        <div>

          <h1>

            Manager Controls

          </h1>

          <p>

            Configure Aria's behaviour

            and customer experience.

          </p>

        </div>


        <div className="manager-actions">


          {/* Reset button */}

          <button

            type="button"

            className="secondary-btn"

            onClick={resetSettings}

            disabled={loading || busy}

          >

            <RotateCcw

              size={17}

              className={

                resetting

                  ? "manager-spin"

                  : ""

              }

            />


            {resetting

              ? "Resetting..."

              : "Reset"}

          </button>


          {/* Save button */}

          <button

            type="button"

            className="primary-btn"

            onClick={saveSettings}

            disabled={

              loading ||

              busy ||

              !dirty

            }

          >

            <Save size={18} />


            {saving

              ? "Saving..."

              : "Save Settings"}

          </button>

        </div>

      </div>


      {/* ================================== */}

      {/* LOADING */}

      {/* ================================== */}


      {loading && (

        <div className="manager-loading">

          <Settings

            size={19}

            className="manager-spin"

          />

          Loading manager settings...

        </div>

      )}


      {/* ================================== */}

      {/* ERROR */}

      {/* ================================== */}


      {error && (

        <div

          className="settings-error"

          role="alert"

        >

          {error}

        </div>

      )}


      {/* ================================== */}

      {/* SUCCESS */}

      {/* ================================== */}


      {saved && (

        <div

          className="settings-success"

          role="status"

        >

          <CheckCircle size={20} />


          Settings saved successfully

          to PostgreSQL.

        </div>

      )}


      {/* ================================== */}

      {/* UNSAVED CHANGES */}

      {/* ================================== */}


      {dirty && !error && (

        <div className="manager-unsaved">

          You have unsaved changes.

        </div>

      )}


      <div className="manager-grid">


        {/* ================================== */}

        {/* CARD 1: LANGUAGE */}

        {/* ================================== */}


        <div className="page-card setting-card">


          <div className="setting-heading">

            <div className="setting-icon">

              <Languages size={23} />

            </div>


            <div>

              <h2>Language</h2>

              <p>

                Choose how Aria communicates.

              </p>

            </div>

          </div>


          <label htmlFor="manager-language">

            Preferred language

          </label>


          <select

            id="manager-language"

            value={settings.language}

            disabled={loading || resetting}

            onChange={(event) =>

              updateSetting(

                "language",

                event.target.value

              )

            }

          >

            {languages.map((language) => (

              <option

                key={language.value}

                value={language.value}

              >

                {language.label}

              </option>

            ))}

          </select>

        </div>


        {/* ================================== */}

        {/* CARD 2: ARIA'S DEFAULT VOICE */}

        {/* ================================== */}


        <div className="page-card setting-card">


          <div className="setting-heading">

            <div className="setting-icon">

              <AudioLines size={23} />

            </div>


            <div>

              <h2>Default Voice</h2>

              <p>

                Select Aria's default

                speaking voice.

              </p>

            </div>

          </div>


          <div className="manager-choice-grid">


            {voices.map((voice) => (

              <button

                type="button"

                key={voice.value}

                disabled={

                  loading || resetting

                }

                aria-pressed={

                  settings.voice === voice.value

                }

                className={`manager-choice ${

                  settings.voice === voice.value

                    ? "selected"

                    : ""

                }`}

                onClick={() =>

                  updateSetting(

                    "voice",

                    voice.value

                  )

                }

              >

                <AudioLines size={20} />


                <div className="manager-voice-label">

                  <strong>

                    {voice.label}

                  </strong>


                  <small>

                    {voice.description}

                  </small>

                </div>

              </button>

            ))}

          </div>


          <p className="manager-voice-status">

            Both options use different female

            voices while keeping Aria as the

            same assistant.

          </p>

        </div>


        {/* ================================== */}

        {/* CARD 3: SPEAKING SPEED */}

        {/* ================================== */}


        <div className="page-card setting-card">


          <div className="setting-heading">

            <div className="setting-icon">

              <Gauge size={23} />

            </div>


            <div>

              <h2>Speaking Speed</h2>

              <p>

                Adjust how quickly Aria speaks.

              </p>

            </div>

          </div>


          <div className="speed-display">

            <strong>

              {Number(settings.speed).toFixed(1)}x

            </strong>


            <span>

              Normal speed: 1.0x

            </span>

          </div>


          <input

            aria-label="Speaking speed"

            className="speed-slider"

            type="range"

            min="0.7"

            max="1.3"

            step="0.1"

            value={settings.speed}

            disabled={loading || resetting}

            onChange={(event) =>

              updateSetting(

                "speed",

                Number(event.target.value)

              )

            }

          />


          <div className="speed-labels">

            <span>0.7x</span>

            <span>1.0x</span>

            <span>1.3x</span>

          </div>

        </div>


        {/* ================================== */}

        {/* CARD 4: CONVERSATION TONE */}

        {/* ================================== */}


        <div className="page-card setting-card">


          <div className="setting-heading">

            <div className="setting-icon">

              <MessageSquare size={23} />

            </div>


            <div>

              <h2>Conversation Tone</h2>

              <p>

                Set Aria's communication

                personality.

              </p>

            </div>

          </div>


          <div className="manager-choice-grid">


            {tones.map((tone) => (

              <button

                type="button"

                key={tone.value}

                disabled={

                  loading || resetting

                }

                aria-pressed={

                  settings.tone === tone.value

                }

                className={`manager-choice ${

                  settings.tone === tone.value

                    ? "selected"

                    : ""

                }`}

                onClick={() =>

                  updateSetting(

                    "tone",

                    tone.value

                  )

                }

              >

                {tone.label}

              </button>

            ))}

          </div>

        </div>


        {/* ================================== */}

        {/* CARD 5: RESPONSE LENGTH */}

        {/* ================================== */}


        <div className="page-card setting-card">


          <div className="setting-heading">

            <div className="setting-icon">

              <FileText size={23} />

            </div>


            <div>

              <h2>Response Length</h2>

              <p>

                Control the amount of detail

                in replies.

              </p>

            </div>

          </div>


          <div className="manager-choice-grid">


            {lengths.map((length) => (

              <button

                type="button"

                key={length.value}

                disabled={

                  loading || resetting

                }

                aria-pressed={

                  settings.responseLength ===

                  length.value

                }

                className={`manager-choice ${

                  settings.responseLength ===

                  length.value

                    ? "selected"

                    : ""

                }`}

                onClick={() =>

                  updateSetting(

                    "responseLength",

                    length.value

                  )

                }

              >

                {length.label}

              </button>

            ))}

          </div>

        </div>


        {/* ================================== */}

        {/* CARD 6: CUSTOMER VOICE CONTROL */}

        {/* ================================== */}


        <div className="page-card setting-card">


          <div className="setting-heading">

            <div className="setting-icon">

              <ShieldCheck size={23} />

            </div>


            <div>

              <h2>

                Customer Voice Control

              </h2>

              <p>

                Allow customers to change

                Aria's voice.

              </p>

            </div>

          </div>


          <div className="toggle-row">


            <div>

              <strong>

                Allow voice switching

              </strong>


              <p>

                Through speech, text or

                manual selection.

              </p>

            </div>


            <button

              type="button"

              role="switch"

              aria-label="Allow voice switching"

              aria-checked={

                settings.allowVoiceChange

              }

              disabled={

                loading || resetting

              }

              className={`toggle-switch ${

                settings.allowVoiceChange

                  ? "enabled"

                  : ""

              }`}

              onClick={() =>

                updateSetting(

                  "allowVoiceChange",

                  !settings.allowVoiceChange

                )

              }

            >

              <span></span>

            </button>

          </div>


          <p className="manager-voice-status">


            {settings.allowVoiceChange

              ? "Customers can switch between Aria Voice 1 and Aria Voice 2 when supported by the active session."

              : "Customer voice switching is disabled. Aria will use the manager's selected default voice."}

          </p>

        </div>


        {/* ================================== */}

        {/* CARD 7: CUSTOM INSTRUCTIONS */}

        {/* ================================== */}


        <div className="page-card setting-card instruction-card">


          <div className="setting-heading">

            <div className="setting-icon">

              <Settings size={23} />

            </div>


            <div>

              <h2>

                Custom Instructions

              </h2>

              <p>

                Define rules Aria must

                follow during calls.

              </p>

            </div>

          </div>


          <textarea

            aria-label="Custom instructions"

            rows="6"

            value={settings.instructions}

            disabled={loading || resetting}

            onChange={(event) =>

              updateSetting(

                "instructions",

                event.target.value

              )

            }

            placeholder="Enter instructions for Aria..."

          />


          <p className="instruction-note">

            Settings are stored in the

            Aura manager database.

          </p>


          <p className="instruction-note">

            Customer verification, privacy,

            cancellation rules and store

            policies must still be followed.

          </p>

        </div>


      </div>


    </div>

  );

}