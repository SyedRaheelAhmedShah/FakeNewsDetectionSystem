# VeriCheck — Real-Time Multilingual AI-Based Fake News Detection and Verification System

![Project Status](https://img.shields.io/badge/Status-Under%20Development-orange)
![Development Phase](https://img.shields.io/badge/Phase-Frontend-blue)
![React Native](https://img.shields.io/badge/React%20Native-0.88.0-61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6)
![Redux Toolkit](https://img.shields.io/badge/Redux%20Toolkit-764ABC)
![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20iOS-green)
![Project](https://img.shields.io/badge/Project-Final%20Year%20Project-purple)

## Project Overview

**VeriCheck** is a research-oriented Final Year Project (FYP) aimed at developing a scalable, multilingual, AI-powered fake news detection and real-time news verification system.

The proposed system aims to analyze news content across different languages, categories, sources and media formats using independently developed and trained machine learning models, Natural Language Processing (NLP), evidence retrieval, source credibility assessment and explainable AI techniques.

Unlike conventional fake news classification applications, VeriCheck aims to combine machine learning predictions with real-world supporting evidence to provide transparent and meaningful verification results.

The project follows a modular development approach, separating frontend development, backend services, database management, AI/ML research, model training and deployment infrastructure.

> **Current Development Status:** Phase 1 — Frontend development and stabilization. Backend development, database integration, model training and real-time evidence verification are planned for subsequent phases.

---

## Problem Statement

The rapid growth of social media and digital news platforms has increased the spread of misinformation, misleading claims and fabricated news.

Traditional manual fact-checking methods can be time-consuming and difficult to scale, particularly when dealing with multilingual content, emerging events and different media formats.

VeriCheck aims to address these challenges through an intelligent verification platform that combines machine learning, natural language processing, evidence-based reasoning and an accessible mobile application.

---

## Project Objectives

- Develop a professional, responsive and maintainable mobile application.
- Support multilingual news analysis and verification.
- Develop and train independent AI/ML models for fake news detection.
- Implement real-time evidence retrieval and claim verification.
- Analyze news articles, URLs, images, documents, audio and video.
- Provide transparent and explainable verification results.
- Evaluate source credibility using evidence-based techniques.
- Support future role-based authentication and authorization.
- Maintain a modular, scalable and secure system architecture.
- Evaluate model performance through systematic research and experimentation.

---

## Current Development Phase

The current development phase focuses exclusively on the frontend application using React Native CLI and TypeScript.

The existing user interface has been preserved while introducing architectural improvements, reusable components, centralized state management, session persistence logic, navigation corrections and native dependency troubleshooting.

### Frontend Implementation Status

| Feature | Status |
|---|---|
| React Native CLI project | Implemented |
| TypeScript architecture | Implemented |
| Modular folder structure | Implemented |
| Splash screen | Implemented |
| Onboarding screens | Implemented |
| Login interface | Implemented |
| Signup interface | Implemented |
| OTP verification interface | Development preview |
| Forgot password interface | Development preview |
| Redux Toolkit integration | Implemented |
| RTK Query foundation | Implemented |
| Axios service configuration | Implemented |
| Typed navigation | Implemented |
| Custom bottom navigation | Implemented |
| Custom drawer navigation | Implemented |
| AsyncStorage session logic | Implemented; runtime validation pending |
| Persistent onboarding logic | Implemented; runtime validation pending |
| Light and dark themes | Implemented |
| Responsive design utilities | Implemented; device testing pending |
| Reusable UI components | Implemented |
| News scanner interface | Implemented |
| Verification result interface | Implemented |
| History interface | Implemented |
| Trending news interface | Implemented; live data pending |
| Educational content and quiz | Implemented |
| Profile and settings interfaces | Implemented |
| Notification interface | Implemented |
| Media picker service | Implemented; integration pending |
| Multilingual UI foundation | Partially implemented |
| Role-based authentication foundation | Implemented |
| Native Android build validation | In progress |
| Performance profiling | Pending |
| Backend and database | Planned |
| AI/ML integration | Planned |

Authentication currently operates as a development preview. No genuine account verification, live OTP delivery or AI-generated news verification is claimed at this stage.

---

## Technology Stack

### Frontend — Current Implementation

| Technology | Purpose |
|---|---|
| React Native CLI | Native mobile application development |
| React | Component-based user interfaces |
| TypeScript | Type-safe application development |
| React Navigation | Stack and tab navigation |
| Redux Toolkit | Centralized state management |
| React Redux | Redux integration with React |
| RTK Query | API fetching and caching foundation |
| Axios | HTTP client and service configuration |
| AsyncStorage | Temporary local session persistence |
| Lucide React Native | Application icons |
| React Native SVG | Vector graphics and icon rendering |
| React Native Safe Area Context | Safe area management |
| React Native Screens | Native screen management |
| React Native Image Picker | Image and video selection |
| React Native Documents Picker | Document and media selection |
| Metro | JavaScript bundling |
| Babel | Source code transformation |
| Gradle | Android build automation |
| ESLint | Code quality and static analysis |
| Prettier | Code formatting |
| Jest | Automated testing foundation |

### Backend — Planned

- Python
- FastAPI
- Pydantic
- SQLAlchemy
- Alembic
- REST APIs
- JWT-based authentication

### Database — Planned

- PostgreSQL for production
- SQLite for local development and experimentation

### Artificial Intelligence and Machine Learning — Planned

- Python
- NumPy
- Pandas
- Scikit-learn
- PyTorch
- Hugging Face Transformers
- Sentence Transformers
- NLTK
- spaCy
- Natural Language Inference (NLI)
- LangGraph, where justified by the verification workflow

### Infrastructure — Planned

- Docker
- Docker Compose
- Model registry
- Automated testing
- Application monitoring
- Deployment pipelines

---

## Frontend Architecture

The frontend follows a modular, layered architecture with separation of concerns between presentation, application state, navigation, services and data access.

```text
React Native Application
          |
          v
Application Providers
Redux Provider / SafeAreaProvider
          |
          v
Session Initialization
AsyncStorage / Redux Hydration
          |
          v
Navigation Layer
RootNavigator / AppShell / TabNavigator
          |
          v
Presentation Layer
Screens / Components / Themes
          |
          v
Application State
Redux Toolkit / Hooks / Selectors
          |
          v
Service Layer
Authentication / Storage / Verification
          |
          v
Data Access Layer
AsyncStorage / Axios / RTK Query
          |
          v
Future Backend and AI Integration
```

### Architectural Principles

- Separation of concerns
- Modular development
- Reusable component architecture
- DRY principles
- SOLID principles where applicable
- Centralized configuration
- Type-safe navigation
- Feature-based state management
- Maintainable service architecture
- Responsive design
- Future scalability

---

## Current Frontend Folder Structure

```text
FakeNewsDetection/
├── android/
├── ios/
│
├── mobile-app/
│   ├── scripts/
│   │   └── configure.cjs
│   │
│   └── src/
│       ├── assets/
│       │   ├── images/
│       │   ├── icons/
│       │   └── fonts/
│       │
│       ├── components/
│       │   ├── common/
│       │   │   ├── AppBar.tsx
│       │   │   ├── AuthLayout.tsx
│       │   │   ├── Gradient.tsx
│       │   │   ├── Icons.tsx
│       │   │   ├── Slider.tsx
│       │   │   ├── TabBar.tsx
│       │   │   └── ui.tsx
│       │   ├── charts/
│       │   │   └── Gauge.tsx
│       │   ├── scanner/
│       │   ├── news/
│       │   └── reports/
│       │
│       ├── screens/
│       │   ├── auth/
│       │   │   ├── LoginScreen.tsx
│       │   │   ├── SignupScreen.tsx
│       │   │   ├── ForgotPasswordScreen.tsx
│       │   │   └── OTPScreen.tsx
│       │   ├── onboarding/
│       │   │   ├── SplashScreen.tsx
│       │   │   └── OnboardingScreen.tsx
│       │   ├── scanner/
│       │   │   ├── ScannerScreen.tsx
│       │   │   └── ResultView.tsx
│       │   ├── trending/
│       │   │   └── TrendingScreen.tsx
│       │   ├── learn/
│       │   │   └── LearnScreen.tsx
│       │   ├── history/
│       │   │   ├── HistoryScreen.tsx
│       │   │   └── Notifications.tsx
│       │   ├── settings/
│       │   │   └── SettingsScreens.tsx
│       │   ├── profile/
│       │   └── reports/
│       │
│       ├── navigation/
│       │   ├── RootNavigator.tsx
│       │   ├── TabNavigator.tsx
│       │   ├── AppShell.tsx
│       │   ├── CustomDrawer.tsx
│       │   ├── DrawerContext.tsx
│       │   └── types.ts
│       │
│       ├── store/
│       │   ├── slices/
│       │   │   ├── authSlice.ts
│       │   │   ├── historySlice.ts
│       │   │   └── settingsSlice.ts
│       │   ├── api/
│       │   │   └── baseApi.ts
│       │   ├── hooks.ts
│       │   └── index.ts
│       │
│       ├── services/
│       │   ├── api.ts
│       │   ├── authService.ts
│       │   ├── sessionStorage.ts
│       │   ├── pickerService.ts
│       │   └── verificationService.ts
│       │
│       ├── hooks/
│       │   └── useT.ts
│       ├── contexts/
│       ├── theme/
│       │   └── index.ts
│       ├── utils/
│       │   ├── responsive.ts
│       │   └── helpers.ts
│       ├── types/
│       │   └── index.ts
│       ├── constants/
│       │   ├── index.ts
│       │   └── translations.ts
│       ├── config/
│       │   ├── index.ts
│       │   └── runtime.ts
│       ├── fixtures/
│       │   └── mock.ts
│       └── App.tsx
│
├── App.tsx
├── index.js
├── app.json
├── package.json
├── package-lock.json
├── babel.config.js
├── metro.config.js
├── tsconfig.json
├── .gitignore
└── README.md
```

Some directories are reserved for future feature development. The native Android and iOS folders and root configuration files belong to the React Native project.

---

## Planned Complete System Architecture

As development progresses, the project will be organized into the following major modules:

```text
fakenewsdetection/
├── mobile-app/       # Mobile frontend
├── backend/          # FastAPI backend
├── ai-engine/        # AI inference and verification
├── ml-training/      # Dataset preparation and training
├── data/             # Application and research data
├── infrastructure/   # Deployment and operations
├── research/         # FYP research and experiments
├── docs/             # Technical documentation
├── .gitignore
├── .env.example
├── docker-compose.yml
├── README.md
└── LICENSE
```

This represents the intended final system architecture, not the current implementation of every module.

---

## Frontend Features

### Authentication and Session Management

The authentication module provides the frontend interfaces and development workflows for:

- User login
- User registration
- OTP verification
- Forgot password
- Session restoration
- Logout

AsyncStorage is used as temporary persistent key-value storage for local development sessions.

The application is designed to restore the saved session during startup so that users do not need to enter their credentials repeatedly.

Passwords, OTP codes, authentication tokens and privileged roles are not persisted in ordinary local session storage.

### Application Startup Flow

```text
Application Launch
        |
        v
Initialize Application Providers
        |
        v
Restore Local Session
        |
        v
Hydrate Redux State
        |
        +-- Saved Session --> Main Application
        |
        +-- No Session ----> Onboarding / Login
```

### Login Flow

```text
Enter Credentials
        |
        v
Input Validation
        |
        v
Development Authentication Service
        |
        v
Save Local Session
        |
        v
Update Redux Authentication State
        |
        v
Navigate to Main Application
```

### Logout Flow

```text
Logout Request
        |
        v
Remove Stored Session
        |
        v
Clear Authentication State
        |
        v
Reset User-Specific Application State
        |
        v
Return to Login Screen
```

Onboarding completion is stored separately from the user session.

Actual persistence across application restarts must be confirmed through Android runtime testing.

---

## State Management

Redux Toolkit is used to maintain centralized application state.

| Module | Responsibility |
|---|---|
| `authSlice` | User profile, authentication state and session hydration |
| `settingsSlice` | Theme, language, onboarding and application preferences |
| `historySlice` | Scanner drafts, verification history and bookmarks |
| `baseApi` | RTK Query foundation for future server-state management |
| `store/hooks.ts` | Typed Redux dispatch and selector hooks |
| `store/index.ts` | Store configuration, reducers and middleware |

Temporary component-specific interactions are managed using local React state where appropriate.

---

## Navigation Architecture

React Navigation provides typed and modular application navigation.

| Component | Responsibility |
|---|---|
| RootNavigator | Authentication and main application routing |
| TabNavigator | Main bottom-tab navigation |
| AppShell | Main application container |
| CustomDrawer | Drawer interface and logout |
| DrawerContext | Shared drawer state |
| Navigation types | Route names and parameter definitions |

The main application includes the following bottom navigation sections:

- Scanner
- Learn
- Trending
- History

Additional screens are accessible through the application navigation and drawer.

---

## Responsive UI and Theme System

The application includes reusable responsive utilities and centralized theme configuration.

The frontend design supports:

- Light theme
- Dark theme
- Centralized color palettes
- Reusable buttons and inputs
- Reusable cards and layout components
- Consistent icons
- Flexible layouts
- Safe area handling
- Scrollable content
- Responsive typography foundation

The objective is to support different Android screen sizes and densities while maintaining a consistent user experience.

Comprehensive tablet, accessibility and physical-device testing remains part of the frontend validation phase.

---

## Multilingual Support

The frontend includes a translation dictionary and reusable translation hook to support future multilingual functionality.

The planned multilingual system will include:

- Multilingual application interfaces
- Automatic news language detection
- Multilingual text preprocessing
- Language-aware AI inference
- Cross-lingual evidence retrieval
- Translation support where required
- Right-to-left layout support where applicable

The complete multilingual verification pipeline has not yet been implemented.

---

## Role-Based Authentication and Authorization

The frontend includes a type-safe foundation for future role-based access control.

| Role | Planned Responsibility |
|---|---|
| User | Submit news for verification and manage personal history |
| Admin | Manage users, system configuration and platform administration |
| Moderator | Review reports and flagged content |
| Fact Checker | Review claims, evidence and verification results |

Development sessions currently use the standard user role.

Actual role-based authorization will be enforced by the future backend. Client-side roles and local storage are not trusted security boundaries.

---

## Development Environment

The project currently uses the following development environment:

| Tool | Version |
|---|---|
| Node.js | 22.17.1 |
| npm | 11.12.0 |
| Java JDK | 17.0.12 |
| React Native | 0.88.0 |
| React | 19.3.0 |
| React Native Community CLI | 20.2.0 |
| Gradle Wrapper | 9.4.1 |
| AsyncStorage | 2.2.0 |
| React Native SVG | 15.16.1 |
| Lucide React Native | 1.79.0 |
| Redux Toolkit | 2.15.0 |

These versions reflect the current development configuration. Full native dependency compatibility remains subject to successful Android compilation and runtime testing.

---

## Installation and Setup

### Prerequisites

Before running the project, install and configure:

- Git
- Node.js 22.11 or later
- npm
- Java JDK compatible with the Android build configuration
- Android Studio
- Android SDK
- Android Emulator or physical Android device
- React Native development environment

React Native environment setup documentation:

https://reactnative.dev/docs/environment-setup

### Step 1: Clone the Repository

```bash
git clone <repository-url>
cd FakeNewsDetection
```

Replace `<repository-url>` with the actual GitHub repository URL.

### Step 2: Install Dependencies

If the repository contains a synchronized `package-lock.json`:

```bash
npm ci
```

Otherwise:

```bash
npm install
```

### Step 3: Verify Dependencies

```bash
npm ls react-native react
npm ls @react-native-async-storage/async-storage
npm ls react-native-svg
```

### Step 4: Verify React Native Configuration

```bash
npx react-native info
npx react-native config
```

### Step 5: Clean the Android Build

For Windows PowerShell:

```powershell
cd android
.\gradlew.bat clean
cd ..
```

For Linux or macOS:

```bash
cd android
./gradlew clean
cd ..
```

Always use the project's Gradle wrapper instead of a globally installed Gradle version.

### Step 6: Start Metro

```bash
npm start -- --reset-cache
```

Keep Metro running.

### Step 7: Run the Android Application

Open a separate terminal in the project root:

```bash
npm run android
```

Ensure that an Android emulator or connected Android device is available.

---

## Available Commands

| Command | Description |
|---|---|
| `npm install` | Install project dependencies |
| `npm ci` | Install dependencies from the lockfile |
| `npm start` | Start Metro bundler |
| `npm run android` | Build and launch Android application |
| `npm run ios` | Build and launch iOS application on a supported macOS environment |
| `npm run typecheck` | Run TypeScript validation |
| `npm run lint` | Run ESLint |
| `npm test` | Run configured Jest tests |
| `npx react-native info` | Display development environment information |
| `npx react-native config` | Display native dependency configuration |

The Android platform is the current development and testing priority. iOS runtime compatibility has not yet been validated.

---

## Android Troubleshooting

### Gradle Version Incompatibility

If the Android build reports an incompatible Gradle version, verify the project wrapper:

```powershell
cd android
.\gradlew.bat --version
```

Use:

```powershell
.\gradlew.bat clean
```

Do not use the globally installed Gradle command when its version is incompatible with the project.

### AsyncStorage Native Module Error

If the application reports:

```text
NativeModule: AsyncStorage is null
```

Verify dependency installation:

```bash
npm ls @react-native-async-storage/async-storage
```

Verify native autolinking:

```bash
npx react-native config
```

Clean and rebuild the Android application.

### React Native SVG Error

If the application reports:

```text
Can't find ViewManager 'RNSVGPath'
```

Verify that `react-native-svg` is installed and detected by native autolinking, then rebuild the Android application.

Reloading Metro alone does not compile newly installed native dependencies.

### Metro Cache Issues

```bash
npm start -- --reset-cache
```

### Native Dependency Changes

Whenever a native dependency is added or changed, a new Android build may be required.

Do not clear application data or uninstall the application unless necessary, because these actions remove locally stored sessions and preferences.

---

## Planned AI Verification Workflow

The future AI engine is intended to implement the following workflow:

```text
News Input
    |
    v
Input Validation and Preprocessing
    |
    v
Language Detection
    |
    v
Claim Extraction
    |
    +-----------------------+
    |                       |
    v                       v
AI/ML Classification    Evidence Retrieval
    |                       |
    v                       v
Model Predictions       Relevant Sources
    |                       |
    +-----------+-----------+
                |
                v
       Claim Verification
                |
                v
      Source Credibility Analysis
                |
                v
       Decision and Reasoning
                |
                v
       Explainable Verification Result
```

The proposed verification system will distinguish between model predictions and evidence-supported conclusions.

Insufficient evidence should result in an uncertain or unverified classification rather than an unsupported claim of authenticity.

No trained AI model or live verification pipeline is currently integrated.

---

## Research and Evaluation Plan

The AI/ML development phase will include:

- Literature review
- Dataset identification and documentation
- Data collection and preprocessing
- Exploratory data analysis
- Traditional machine learning experiments
- Transformer-based model training
- Multilingual model evaluation
- Claim and evidence matching
- Source credibility research
- Model comparison
- Error analysis
- Explainability
- Research documentation

Planned evaluation metrics include:

- Accuracy
- Precision
- Recall
- F1-score
- Confusion matrix
- Evidence retrieval relevance
- Multilingual performance
- Inference latency
- Model calibration and uncertainty

Research results and performance metrics will be published after actual experimentation and evaluation.

---

## Development Roadmap

### Phase 1 — Frontend Development and Stabilization

- [x] Existing frontend analysis
- [x] Modular folder structure
- [x] React Native CLI and TypeScript configuration
- [x] Reusable component architecture
- [x] Redux Toolkit integration
- [x] Typed navigation
- [x] Light and dark theme foundation
- [x] Responsive design utilities
- [x] Local session management logic
- [x] AsyncStorage dependency synchronization
- [x] AsyncStorage autolinking detection
- [x] Role-based architecture foundation
- [ ] Complete Android native build validation
- [ ] Resolve remaining runtime issues
- [ ] Verify persistent login and logout
- [ ] Complete multilingual UI
- [ ] Complete media input integration
- [ ] Persist application preferences
- [ ] Complete responsive device testing
- [ ] Performance profiling and optimization
- [ ] Complete frontend automated testing

### Phase 2 — Backend and Database

- [ ] FastAPI project architecture
- [ ] PostgreSQL database
- [ ] SQLAlchemy models
- [ ] Alembic migrations
- [ ] JWT authentication
- [ ] Role-based authorization
- [ ] User management
- [ ] Verification history APIs
- [ ] Media upload APIs

### Phase 3 — AI/ML Research and Model Development

- [ ] Dataset collection
- [ ] Data preprocessing
- [ ] Feature extraction
- [ ] Traditional ML baseline models
- [ ] Deep learning models
- [ ] Transformer-based models
- [ ] Multilingual inference
- [ ] Model evaluation and comparison
- [ ] Model registry

### Phase 4 — Real-Time News Verification

- [ ] Claim extraction
- [ ] Real-time evidence retrieval
- [ ] Semantic similarity
- [ ] Natural Language Inference
- [ ] Source credibility assessment
- [ ] Multimedia verification
- [ ] Explainable decision engine

### Phase 5 — Integration, Testing and Deployment

- [ ] Frontend and backend integration
- [ ] AI inference integration
- [ ] End-to-end testing
- [ ] Security testing
- [ ] Performance optimization
- [ ] Docker configuration
- [ ] Deployment
- [ ] Final FYP documentation

---

## Security and Privacy

The project follows a security-conscious development approach.

- Do not store plaintext passwords.
- Do not persist OTP codes or authentication secrets.
- Do not hardcode production credentials.
- Do not commit API keys or private environment files.
- Do not commit Android signing credentials.
- Use centralized configuration.
- Validate user inputs.
- Separate development fixtures from production data.
- Enforce privileged access through future backend authorization.
- Use secure credential storage for future production authentication.

Current authentication is intended only for frontend development and must not be treated as production-grade identity verification.

---

## Testing and Quality Assurance

The frontend validation process includes:

- TypeScript validation
- ESLint checks
- Dependency compatibility checks
- Native Android compilation
- Navigation testing
- Authentication workflow testing
- Session persistence testing
- Logout testing
- Theme testing
- Responsive layout testing
- Media picker testing
- Performance profiling

Run available development checks using:

```bash
npm run typecheck
npm run lint
npm test
```

Passing these commands and completing emulator acceptance tests are required before marking the frontend phase as complete.

---

## Current Limitations

- Backend services are not implemented.
- Production authentication is not available.
- OTP and password-reset workflows are development previews.
- Actual news verification is not available.
- AI/ML models have not been trained or integrated.
- Trending news is not connected to live data.
- Complete multimedia verification is pending.
- Full multilingual support is pending.
- Android runtime validation remains in progress.
- iOS compatibility has not been tested.
- Production deployment has not been completed.

Development fixtures are used only for educational content, interface previews and testing. Fabricated predictions are not presented as genuine AI verification results.

---

## Contributing

This repository is maintained as an academic Final Year Project.

Suggestions, issue reports and technical feedback are welcome.

For proposed contributions:

1. Fork the repository.
2. Create a feature branch.
3. Follow the existing architecture and coding conventions.
4. Test the proposed changes.
5. Submit a pull request with a clear description.

---

## License

A project license will be selected in accordance with the academic institution's requirements and project ownership policies.

Third-party libraries remain subject to their respective licenses.

---

## Academic Purpose

VeriCheck is being developed as a Final Year Project to explore the practical application of artificial intelligence, machine learning, natural language processing, mobile application development and evidence-based misinformation detection.

The project aims to contribute toward more transparent, accessible and research-driven digital news verification.

---

**Project:** VeriCheck

**Full Title:** Real-Time Multilingual AI-Based Fake News Detection and Verification System

**Project Type:** Final Year Project (FYP)

**Current Phase:** Frontend Development and Stabilization

**Development Approach:** Modular, Scalable, Research-Oriented and Evidence-Based

**Status:** Active Development
