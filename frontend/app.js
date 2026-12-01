
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
    VRMLoaderPlugin,
    VRMUtils
} from "@pixiv/three-vrm";

// ==========================================
// PROJECT EVA CONFIGURATION
// ==========================================

const API_URL = "http://127.0.0.1:8000/chat";
const AVATAR_URL = "/eva.vrm";

// ==========================================
// DOM ELEMENTS
// ==========================================

const canvas = document.getElementById("evaCanvas");
const avatarLoading = document.getElementById("avatarLoading");
const avatarError = document.getElementById("avatarError");

const chatForm = document.getElementById("chatForm");
const messageInput = document.getElementById("messageInput");
const messagesContainer = document.getElementById("messages");

const sendButton = document.getElementById("sendButton");
const clearButton = document.getElementById("clearButton");
const stopButton = document.getElementById("stopButton");

const statusText = document.getElementById("statusText");
const micButton = document.getElementById("micButton");
const voiceHint = document.getElementById("voiceHint");

// ==========================================
// 3D AVATAR ENGINE
// ==========================================

let scene;
let camera;
let renderer;
let evaVRM = null;

let clock;
let headBone = null;

let avatarSpeaking = false;
let avatarLoaded = false;

let blinkTimer = 0;
let nextBlink = 3;

let speakingTime = 0;

function initializeAvatar() {

    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(
        30,
        1,
        0.1,
        100
    );

    renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true
    });

    renderer.setPixelRatio(
        Math.min(window.devicePixelRatio, 2)
    );

    renderer.outputColorSpace = THREE.SRGBColorSpace;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    clock = new THREE.Clock();

    // Lighting

    const ambientLight = new THREE.HemisphereLight(
        0xffffff,
        0x64748b,
        2
    );

    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(
        0xffffff,
        3
    );

    keyLight.position.set(1, 2, 3);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(
        0x9999ff,
        1.5
    );

    fillLight.position.set(-3, 1, 2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(
        0x818cf8,
        2
    );

    rimLight.position.set(0, 2, -3);
    scene.add(rimLight);

    // VRM loader

    const loader = new GLTFLoader();

    loader.register(parser =>
        new VRMLoaderPlugin(parser)
    );

    avatarLoading.classList.remove("hidden");
    avatarError.classList.add("hidden");

    loader.load(
        AVATAR_URL,

        gltf => {

            try {

                evaVRM = gltf.userData.vrm;

                if (!evaVRM) {
                    throw new Error("VRM model could not be parsed.");
                }

                VRMUtils.removeUnnecessaryVertices(gltf.scene);
                VRMUtils.combineSkeletons(gltf.scene);
                

                scene.add(evaVRM.scene);

                // Center and frame model

                const bounds = new THREE.Box3().setFromObject(
                    evaVRM.scene
                );

                const size = new THREE.Vector3();
                const center = new THREE.Vector3();

                bounds.getSize(size);
                bounds.getCenter(center);

                evaVRM.scene.position.x = -center.x;
                evaVRM.scene.position.y = -bounds.min.y;
                evaVRM.scene.position.z = -center.z;

                const modelHeight = Math.max(size.y, 1);

                camera.position.set(
                    0,
                    modelHeight * 0.64,
                    modelHeight * 2.8
                );

                camera.lookAt(
                    0,
                    modelHeight * 0.58,
                    0
                );

                camera.near = 0.01;
                camera.far = 100;
                camera.updateProjectionMatrix();

                headBone = evaVRM.humanoid?.getNormalizedBoneNode(
                    "head"
                );

                avatarLoaded = true;

                avatarLoading.classList.add("hidden");

                console.log("EVA VRM loaded successfully.");
                console.log("VRM version:", evaVRM.meta?.metaVersion);

                statusText.textContent = "EVA is online";

                resizeAvatar();

            } catch (error) {

                console.error("Avatar initialization error:", error);

                avatarLoading.classList.add("hidden");
                avatarError.classList.remove("hidden");

                statusText.textContent = "Avatar initialization error";
            }
        },

        progress => {

            if (progress.total > 0) {

                const percentage = Math.round(
                    progress.loaded / progress.total * 100
                );

                avatarLoading.querySelector("span").textContent =
                    `Loading EVA... ${percentage}%`;
            }
        },

        error => {

            console.error("Could not load EVA model:", error);

            avatarLoading.classList.add("hidden");
            avatarError.classList.remove("hidden");

            statusText.textContent = "Avatar loading failed";
        }
    );

    window.addEventListener("resize", resizeAvatar);

    animateAvatar();
}

// ==========================================
// RESIZE 3D VIEW
// ==========================================

function resizeAvatar() {

    if (!renderer || !camera) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (!width || !height) return;

    renderer.setSize(width, height, false);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
}

// ==========================================
// AVATAR EXPRESSIONS
// ==========================================

function setExpression(name, value) {

    if (!evaVRM?.expressionManager) return;

    try {
        evaVRM.expressionManager.setValue(
            name,
            THREE.MathUtils.clamp(value, 0, 1)
        );
    } catch (error) {
        console.warn("Expression unavailable:", name);
    }
}

// ==========================================
// BLINKING AND SPEAKING
// ==========================================

function updateAvatar(delta) {

    if (!evaVRM) return;

    speakingTime += delta;
    blinkTimer += delta;

    // Natural head movement

    if (headBone) {

        const idleMovement = Math.sin(speakingTime * 0.8);

        headBone.rotation.y =
            idleMovement * 0.045;

        headBone.rotation.x =
            Math.sin(speakingTime * 0.6) * 0.018;
    }

    // Automatic blinking

    if (blinkTimer >= nextBlink) {

        setExpression("blink", 1);

        window.setTimeout(() => {
            setExpression("blink", 0);
        }, 130);

        blinkTimer = 0;
        nextBlink = 2.5 + Math.random() * 3;
    }

    // Talking animation

    if (avatarSpeaking) {

        const mouthMovement =
            0.2 + Math.abs(Math.sin(speakingTime * 9)) * 0.65;

        setExpression("aa", mouthMovement);

        setExpression(
            "oh",
            Math.abs(Math.sin(speakingTime * 5)) * 0.3
        );

    } else {

        setExpression("aa", 0);
        setExpression("oh", 0);
    }

    evaVRM.update(delta);
}

// ==========================================
// RENDER LOOP
// ==========================================

function animateAvatar() {

    requestAnimationFrame(animateAvatar);

    if (!renderer || !scene || !camera) return;

    const delta = Math.min(clock.getDelta(), 0.05);

    updateAvatar(delta);

    renderer.render(scene, camera);
}

function setAvatarSpeaking(value) {

    avatarSpeaking = value;

    if (!value) {
        setExpression("aa", 0);
        setExpression("oh", 0);
    }
}

// Start avatar engine

initializeAvatar();

// ==========================================
// CONVERSATION MEMORY
// ==========================================

function generateConversationId() {

    return window.crypto?.randomUUID
        ? crypto.randomUUID()
        : "eva-" + Date.now();
}

let conversationId =
    localStorage.getItem("eva_conversation_id") ||
    generateConversationId();

localStorage.setItem(
    "eva_conversation_id",
    conversationId
);

// ==========================================
// TEXT TO SPEECH
// ==========================================

const speechSupported =
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window;

let availableVoices = [];

function loadVoices() {

    if (!speechSupported) return;

    availableVoices = window.speechSynthesis.getVoices();
}

if (speechSupported) {

    loadVoices();

    window.speechSynthesis.onvoiceschanged = loadVoices;
}

function getPreferredVoice() {

    const preferences = [
        "Microsoft Heera",
        "Google UK English Female",
        "Microsoft Zira"
    ];

    for (const preferred of preferences) {

        const voice = availableVoices.find(v =>
            v.name.includes(preferred)
        );

        if (voice) return voice;
    }

    return availableVoices.find(v =>
        v.lang.toLowerCase().startsWith("en")
    ) || null;
}

function stopSpeaking() {

    if (speechSupported) {
        window.speechSynthesis.cancel();
    }

    setAvatarSpeaking(false);
}

function speakText(text) {

    if (!speechSupported || !text) return;

    stopSpeaking();
    loadVoices();

    const utterance = new SpeechSynthesisUtterance(text);

    const selectedVoice = getPreferredVoice();

    console.log("EVA selected voice:", selectedVoice?.name);

    if (selectedVoice) {

        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang;

    } else {

        utterance.lang = "en-IN";
    }

    utterance.rate = 1.15;
    utterance.pitch = 1;
    utterance.volume = 1;

    utterance.onstart = () => {

        statusText.textContent = "EVA is speaking...";

        setAvatarSpeaking(true);
    };

    utterance.onend = () => {

        setAvatarSpeaking(false);

        statusText.textContent = "Online";
    };

    utterance.onerror = event => {

        setAvatarSpeaking(false);

        console.error("Speech error:", event.error);

        statusText.textContent = "Voice playback error";
    };

    window.speechSynthesis.speak(utterance);
}

// ==========================================
// DISPLAY MESSAGES
// ==========================================

function addMessage(text, sender) {

    const messageElement = document.createElement("div");

    messageElement.classList.add(
        "message",
        `${sender}-message`
    );

    const avatar = document.createElement("div");

    avatar.classList.add("message-avatar");

    avatar.textContent = sender === "eva" ? "E" : "Y";

    const bubble = document.createElement("div");

    bubble.classList.add("bubble");

    if (sender === "eva") {

        const senderName = document.createElement("span");

        senderName.classList.add("sender");
        senderName.textContent = "EVA";

        bubble.appendChild(senderName);
    }

    const messageText = document.createElement("p");

    messageText.textContent = text;

    bubble.appendChild(messageText);

    if (sender === "eva") {

        const speakButton = document.createElement("button");

        speakButton.type = "button";
        speakButton.classList.add("speak-button");
        speakButton.textContent = "🔊 Speak";

        speakButton.addEventListener("click", () => {
            speakText(text);
        });

        bubble.appendChild(speakButton);
    }

    messageElement.appendChild(avatar);
    messageElement.appendChild(bubble);

    messagesContainer.appendChild(messageElement);

    messagesContainer.scrollTop =
        messagesContainer.scrollHeight;
}

// ==========================================
// THINKING INDICATOR
// ==========================================

function showThinking() {

    const element = document.createElement("div");

    element.id = "thinkingMessage";
    element.classList.add("message", "eva-message");

    element.textContent = "EVA is thinking...";

    messagesContainer.appendChild(element);

    messagesContainer.scrollTop =
        messagesContainer.scrollHeight;
}

function removeThinking() {

    document.getElementById("thinkingMessage")?.remove();
}

// ==========================================
// SEND MESSAGE TO GEMINI
// ==========================================

async function sendMessage(message, speakResponse = false) {

    const userMessage = message.trim();

    if (!userMessage || sendButton.disabled) return;

    stopSpeaking();

    addMessage(userMessage, "user");

    messageInput.value = "";

    sendButton.disabled = true;

    statusText.textContent = "EVA is thinking...";

    showThinking();

    try {

        const response = await fetch(API_URL, {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                message: userMessage,

                conversation_id: conversationId
            })
        });

        if (!response.ok) {

            throw new Error(
                "Server error: " + response.status
            );
        }

        const data = await response.json();

        if (!data.response) {

            throw new Error("Invalid response from EVA");
        }

        removeThinking();

        addMessage(data.response, "eva");

        statusText.textContent = "Online";

        if (speakResponse) {

            speakText(data.response);
        }

    } catch (error) {

        console.error("Chat error:", error);

        removeThinking();

        addMessage(
            "Sorry, I am having trouble connecting to my AI service. Please try again.",
            "eva"
        );

        statusText.textContent = "Connection error";

    } finally {

        sendButton.disabled = false;

        messageInput.focus();
    }
}

// ==========================================
// CHAT SUBMISSION
// ==========================================

chatForm.addEventListener("submit", event => {

    event.preventDefault();

    sendMessage(messageInput.value, false);
});

messageInput.addEventListener("keydown", event => {

    if (event.key === "Enter" && !event.shiftKey) {

        event.preventDefault();

        chatForm.requestSubmit();
    }
});

// ==========================================
// SPEECH RECOGNITION
// ==========================================

const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

let recognition = null;
let isListening = false;

let finalTranscript = "";
let shouldSendTranscript = false;

if (SpeechRecognition) {

    recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {

        isListening = true;

        finalTranscript = "";
        shouldSendTranscript = true;

        micButton.classList.add("listening");
        micButton.textContent = "⏹";

        voiceHint.textContent = "Listening... Speak now.";

        statusText.textContent = "Listening to you...";

        messageInput.value = "";
    };

    recognition.onresult = event => {

        let interimTranscript = "";

        for (
            let i = event.resultIndex;
            i < event.results.length;
            i++
        ) {

            const transcript =
                event.results[i][0].transcript;

            if (event.results[i].isFinal) {

                finalTranscript += transcript + " ";

            } else {

                interimTranscript += transcript;
            }
        }

        messageInput.value =
            (finalTranscript + interimTranscript).trim();
    };

    recognition.onerror = event => {

        console.error(
            "Speech recognition error:",
            event.error
        );

        shouldSendTranscript = false;

        if (
            event.error === "not-allowed" ||
            event.error === "service-not-allowed"
        ) {

            voiceHint.textContent =
                "Microphone permission denied. Allow microphone access.";

        } else if (event.error === "no-speech") {

            voiceHint.textContent =
                "No speech detected. Please try again.";

        } else {

            voiceHint.textContent =
                "Voice recognition error: " + event.error;
        }
    };

    recognition.onend = () => {

        isListening = false;

        micButton.classList.remove("listening");
        micButton.textContent = "🎙";

        const transcript = finalTranscript.trim();

        if (shouldSendTranscript && transcript) {

            voiceHint.textContent =
                "Sending your message to EVA...";

            sendMessage(transcript, true);

        } else {

            statusText.textContent = "Online";
        }

        shouldSendTranscript = false;
    };

} else {

    micButton.disabled = true;

    voiceHint.textContent =
        "Speech recognition is not supported. Try Chrome or Edge.";
}

// ==========================================
// MICROPHONE
// ==========================================

micButton.addEventListener("click", () => {

    if (!recognition) return;

    if (isListening) {

        shouldSendTranscript = false;

        recognition.stop();

        voiceHint.textContent = "Listening stopped.";

        return;
    }

    stopSpeaking();

    finalTranscript = "";
    shouldSendTranscript = true;

    try {

        recognition.start();

    } catch (error) {

        console.error("Microphone error:", error);

        voiceHint.textContent =
            "Could not start microphone. Please try again.";
    }
});

// ==========================================
// INITIAL WELCOME SPEAK BUTTON
// ==========================================

document.querySelectorAll("[data-speak]").forEach(button => {

    button.addEventListener("click", () => {

        speakText(button.dataset.speak);
    });
});

// ==========================================
// CLEAR CHAT
// ==========================================

clearButton.addEventListener("click", () => {

    stopSpeaking();

    if (isListening && recognition) {

        shouldSendTranscript = false;

        recognition.stop();
    }

    messagesContainer.innerHTML = "";

    conversationId = generateConversationId();

    localStorage.setItem(
        "eva_conversation_id",
        conversationId
    );

    addMessage(
        "Hello! I'm EVA. What would you like to talk about?",
        "eva"
    );

    statusText.textContent = "Online";

    voiceHint.textContent =
        "Click the microphone and speak to EVA.";
});

// ==========================================
// STOP SPEAKING
// ==========================================

stopButton.addEventListener("click", () => {

    stopSpeaking();

    statusText.textContent = "Online";
});

// ==========================================
// SUGGESTION BUTTONS
// ==========================================

document.querySelectorAll(
    ".suggestion, .suggestion-btn, .suggestion-button, [data-suggestion]"
).forEach(button => {

    button.addEventListener("click", () => {

        const suggestion =
            button.dataset.suggestion ||
            button.textContent.trim();

        sendMessage(suggestion, false);
    });
});

// ==========================================
// INITIALIZATION
// ==========================================

console.log("EVA frontend initialized.");
console.log("Three.js avatar engine initialized.");
console.log("Speech recognition:", Boolean(SpeechRecognition));
console.log("Speech synthesis:", speechSupported);
