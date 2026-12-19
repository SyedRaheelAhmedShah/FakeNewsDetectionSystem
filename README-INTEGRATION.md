# VeriCheck — original GitHub notebook integration

The original React Native frontend is retained. `back-end/` contains new Python glue code, not a rewritten ML implementation. Source: https://github.com/kapilsinghnegi/Fake-News-Detection (Kapil Singh Negi; repository lists MIT license). Keep the upstream LICENSE and attribution when redistributing. Dataset rights may be separate.

## What is and is not bundled

The original notebook, MIT license and README supplied by the user are preserved in `back-end/upstream/`. The three original CSV files are already extracted into `back-end/training-data/`: `Fake.csv` (23,481 rows), `True.csv` (21,417 rows), and `manual_testing.csv` (20 rows). SHA-256 checksums are recorded in `back-end/source-manifest.json`. There is no repository-fetch script, Git command, or remote dependency for data or notebook loading. Once Python dependencies are installed, training and prediction use local files only. Original documentation retains attribution; it is not used for runtime downloads.

`train.py` executes the original notebook code cells in order through the manual-testing function definition, skipping only the subsequent interactive input cells. The original TF-IDF and four model implementations and parameters are unchanged. The original split and shuffle are not seeded, so repeated runs may differ. The adapter saves the fitted vectorizer and models together in `models.joblib`. This artifact is not bundled: train locally using the installed dependency versions. Full training was not completed in the packaging environment; the original data loaded and execution reached the preprocessing cell, and the API contract was tested separately with stub outputs.

## 1. Backend (Windows PowerShell, from extracted project root)

Python 3.13 (64-bit) compatible dependency pins are included. Run each line in order:

```powershell
cd back-end
python -m pip install --only-binary=:all: -r requirements.txt
python train.py
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Training can take considerable time, especially the decision tree and random forest. Wait for `Trained models saved:` before starting the server. Do not interrupt training unless necessary. The original notebook may emit harmless pandas and regex warnings. Open http://127.0.0.1:8000/health and confirm `model_file_exists` is `true`. Open http://127.0.0.1:8000/docs for API testing. Register and log in before submitting a verification request.

If you have an existing working React Native project, copy the contents of the `update` folder into it, preserving the existing `android/` and `ios/` folders and existing native configuration. Back up your project and any existing SQLite database first. Do not overwrite your local database with another database; this ZIP does not include one. If your dependencies are already installed and compatible, use your existing installation.

## 2. Frontend

Your original ZIP contains JavaScript/TypeScript React Native source, but **no `android/` or `ios/` native project directories or dependency installation**. Merge the frontend files from this ZIP into your existing compatible React Native native project (keep your existing working Android/iOS configuration). The original package.json versions are preserved, not verified here. If you do not already have a native project, initialize a compatible React Native project separately first. Ensure debug HTTP is enabled for local development. The configured API URL is `http://10.0.2.2:8000` for the standard Android emulator. For iOS simulator or Android `adb reverse tcp:8000 tcp:8000`, set `API_BASE_URL=http://127.0.0.1:8000` using the supplied `npm run configure` script, then rebuild/reload. On Windows PowerShell use `$env:API_BASE_URL='http://127.0.0.1:8000'; npm run configure`. Keep the backend terminal running.

From the React Native project root, install dependencies and start Metro (`npm install`, `npm start`), then run `npm run android` in another terminal. These commands require the native directories and compatible dependency versions described above. No frontend build was executed here.

Register a local test account, then log in and paste an English news article into Verify. The existing API call will display the original four classifier outputs. Majority vote is new adapter logic (tie = no majority), not part of the original notebook. Unknown-vocabulary input is not classified. No fabricated confidence score or web evidence is shown; the factual verdict remains Unverified. Links and files remain unsupported, as in the original frontend. Chat remains retrieval of existing local reports.

The adapter adds local SQLite registration, login, logout, session-scoped report history and deletion. Real email/OTP, password reset and production deployment are not implemented. Use only a local development server and test credentials, not personal passwords. Do not expose it to the public internet. Do not load untrusted model pickle/joblib files.

## 3. Check

Run `python -m unittest test_api` from back-end. The test uses stub model outputs only to check the API contract, auth, and report history; it is not a model quality test.
