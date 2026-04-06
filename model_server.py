# This script creates a web server that hosts our trained AI model.
# It uses Flask to handle web requests and scikit-learn for the machine learning model.

import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score
from flask import Flask, request, jsonify
from flask_cors import CORS
import os

# --- 1. MODEL TRAINING ---

# Initialize a Flask application
app = Flask(__name__)
# Enable Cross-Origin Resource Sharing (CORS) to allow our frontend to talk to this server
CORS(app)

# Global variable to hold our trained model
model = None

def train_model():
    """
    This function loads the dataset, trains the Random Forest model,
    and stores it in the global 'model' variable.
    """
    global model
    
    # Define the path to the dataset file
    dataset_path = 'heart.csv'
    
    # Check if the dataset file exists
    if not os.path.exists(dataset_path):
        print(f"!!! ERROR: Dataset file not found at '{dataset_path}'")
        print("!!! Please download 'heart.csv' from Kaggle and place it in the same folder as this script.")
        return

    # Load the dataset using pandas
    print("-> Loading dataset...")
    df = pd.read_csv(dataset_path)

    # Define the features (inputs) and the target (output)
    # These are the columns the model will use to learn
    # CORRECTED: Changed 'trestbps' to 'trtbps' to match the CSV file
    features = ['age', 'trtbps', 'chol', 'fbs']
    target = 'output' # Also corrected 'target' to 'output' to match the CSV

    X = df[features]
    y = df[target]

    # Split the data into training and testing sets
    # 80% for training, 20% for testing the model's accuracy
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    # Initialize the Random Forest Classifier
    # n_estimators=100 means it builds 100 decision trees
    print("-> Training the Random Forest model...")
    model = RandomForestClassifier(n_estimators=100, random_state=42)
    
    # Train the model on the training data
    model.fit(X_train, y_train)

    # Evaluate the model's performance on the test data
    y_pred = model.predict(X_test)
    acc = accuracy_score(y_test, y_pred)
    print(f"-> Model trained successfully! Accuracy: {acc:.2f}")

# --- 2. API ENDPOINT ---

@app.route('/predict', methods=['POST'])
def predict():
    """
    This function defines the /predict API endpoint.
    It receives patient data, uses the trained model to make a prediction,
    and returns the result.
    """
    if model is None:
        return jsonify({'error': 'Model is not trained yet. Check server logs.'}), 500
        
    try:
        # Get the JSON data sent from the frontend
        data = request.get_json()
        
        # Prepare the data for the model (must be in the same order as training)
        # The keys here ('trestbps') are sent from the frontend, so they are correct.
        input_data = [data['age'], data['trestbps'], data['chol'], data['fbs']]
        
        # Use the model to predict the probability for each class (0 and 1)
        prediction_proba = model.predict_proba([input_data])
        
        # The prediction is the class with the higher probability (0 or 1)
        prediction = model.predict([input_data])[0]
        
        # The confidence is the highest probability
        confidence = prediction_proba[0][prediction]

        # Convert the numeric prediction to a human-readable label
        risk_level = "High Risk" if prediction == 1 else "Low Risk"

        # Send the result back to the frontend
        return jsonify({
            'risk_level': risk_level,
            'confidence': confidence
        })
        
    except Exception as e:
        print(f"!!! PREDICTION ERROR: {e}")
        return jsonify({'error': 'An error occurred during prediction.'}), 400

# --- 3. SERVER STARTUP ---

if __name__ == '__main__':
    # Train the model as soon as the server starts
    train_model()
    # Run the Flask server on port 5000, accessible from any IP address
    app.run(host='0.0.0.0', port=5000)

