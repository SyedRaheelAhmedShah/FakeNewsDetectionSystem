npx react-native start --port 8082 --reset-cache



npm ls @react-native-async-storage/async-storage


for running backend
python -m uvicorn main:app --reload --port 8000



ISOT fake news detection  (binary text classification) = training-data
LIAR ko tsv sy csv main convert kiya hai
Wellfake

python train.py --inspect............Ye command har dataset ke columns, records, labels aur sample text show karegi terminal main.
python train.py --check-only....Ye command check karegi:
- Dataset loading
- Label standardization
- Empty records removal
- Duplicate news removal
- Conflicting labels removal
- Final eligible training records


python -m pip check...No broken requirements found.