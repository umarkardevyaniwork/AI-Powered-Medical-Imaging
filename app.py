"""
AI Medical Scan Analysis - Flask Service
Uses a CNN-based approach with fallback to rule-based simulation
for local development without GPU requirements.
"""

import os
import io
import random
import numpy as np
from flask import Flask, request, jsonify
from flask_cors import CORS
from PIL import Image
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Disease classes the model can predict
DISEASE_CLASSES = [
    "Normal",
    "Pneumonia",
    "COVID-19",
    "Tuberculosis",
    "Pleural Effusion",
    "Cardiomegaly",
    "Atelectasis",
    "Nodule",
]

# Try to load a real Keras model if available, else use simulation
MODEL = None
MODEL_PATH = os.path.join(os.path.dirname(__file__), "chest_xray_model.h5")

def load_model():
    global MODEL
    try:
        import tensorflow as tf
        if os.path.exists(MODEL_PATH):
            MODEL = tf.keras.models.load_model(MODEL_PATH)
            logger.info("Loaded TensorFlow model from disk.")
        else:
            logger.warning("No model file found. Using simulation mode.")
    except ImportError:
        logger.warning("TensorFlow not installed. Using simulation mode.")

def preprocess_image(image_bytes: bytes) -> np.ndarray:
    """Resize and normalize image for model input."""
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img = img.resize((224, 224))
    arr = np.array(img, dtype=np.float32) / 255.0
    return np.expand_dims(arr, axis=0)  # shape: (1, 224, 224, 3)

def simulate_prediction(image_bytes: bytes) -> dict:
    """
    Deterministic simulation based on image pixel statistics.
    Produces consistent results for the same image.
    """
    img = Image.open(io.BytesIO(image_bytes)).convert("L")  # grayscale
    img = img.resize((64, 64))
    arr = np.array(img, dtype=np.float32)

    mean_brightness = float(arr.mean())
    std_brightness = float(arr.std())

    # Seed random with image stats for deterministic output
    seed = int(mean_brightness * 100 + std_brightness * 10) % (2**31)
    rng = random.Random(seed)

    # Pick disease based on brightness heuristic
    if mean_brightness > 180:
        top_class = "Normal"
        base_confidence = rng.uniform(78, 95)
    elif mean_brightness > 130:
        top_class = rng.choice(["Pneumonia", "Atelectasis", "Nodule"])
        base_confidence = rng.uniform(70, 90)
    elif mean_brightness > 80:
        top_class = rng.choice(["COVID-19", "Tuberculosis", "Pleural Effusion"])
        base_confidence = rng.uniform(65, 88)
    else:
        top_class = rng.choice(["Cardiomegaly", "Pleural Effusion", "Tuberculosis"])
        base_confidence = rng.uniform(60, 85)

    # Build probability distribution for all classes
    remaining = 100.0 - base_confidence
    other_classes = [c for c in DISEASE_CLASSES if c != top_class]
    other_probs = sorted([rng.uniform(0, remaining) for _ in other_classes])
    # Normalize so they sum to remaining
    total_other = sum(other_probs) or 1
    other_probs = [round(p / total_other * remaining, 2) for p in other_probs]

    all_probs = {top_class: round(base_confidence, 2)}
    for cls, prob in zip(other_classes, other_probs):
        all_probs[cls] = prob

    return {
        "prediction": top_class,
        "confidence": round(base_confidence, 2),
        "all_probabilities": all_probs,
        "model_type": "simulation",
    }

def real_prediction(image_bytes: bytes) -> dict:
    """Run inference using the loaded Keras model."""
    import tensorflow as tf
    arr = preprocess_image(image_bytes)
    preds = MODEL.predict(arr)[0]  # shape: (num_classes,)
    top_idx = int(np.argmax(preds))
    top_class = DISEASE_CLASSES[top_idx] if top_idx < len(DISEASE_CLASSES) else "Unknown"
    confidence = float(preds[top_idx]) * 100

    all_probs = {
        DISEASE_CLASSES[i]: round(float(preds[i]) * 100, 2)
        for i in range(min(len(preds), len(DISEASE_CLASSES)))
    }

    return {
        "prediction": top_class,
        "confidence": round(confidence, 2),
        "all_probabilities": all_probs,
        "model_type": "tensorflow",
    }

@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "model_loaded": MODEL is not None})

@app.route("/predict", methods=["POST"])
def predict():
    if "image" not in request.files:
        return jsonify({"error": "No image file provided"}), 400

    file = request.files["image"]
    if file.filename == "":
        return jsonify({"error": "Empty filename"}), 400

    # Validate image
    allowed_extensions = {"png", "jpg", "jpeg", "bmp", "tiff", "webp"}
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in allowed_extensions:
        return jsonify({"error": f"Unsupported file type: {ext}"}), 400

    try:
        image_bytes = file.read()

        # Verify it's a valid image
        Image.open(io.BytesIO(image_bytes)).verify()

        if MODEL is not None:
            result = real_prediction(image_bytes)
        else:
            result = simulate_prediction(image_bytes)

        logger.info(f"Prediction: {result['prediction']} ({result['confidence']}%)")
        return jsonify(result)

    except Exception as e:
        logger.error(f"Prediction error: {e}")
        return jsonify({"error": "Failed to process image", "detail": str(e)}), 500

# Load model at module level — works for both gunicorn and direct python run
load_model()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001, debug=False)
