# Terminal Auth Router

**A system-wide browser and profile routing utility for macOS, with future Windows support.**

Version: 0.1.0 (Initial Project Specification)  
Status: Planning / Initial Development  
Primary Platform: macOS  
Future Platform: Windows  
Application Type: Desktop Utility

---

## 1. Project Overview

Terminal Auth Router is a lightweight desktop application designed to give users complete control over where external links open.

Modern computers typically use a default browser to handle links opened by other applications. This creates a problem when users operate multiple browsers, browser profiles, development environments, or online accounts.

For example:
- A developer may have multiple Google accounts signed into different Chrome profiles.
- VS Code may initiate an authentication process that opens the wrong browser profile.
- Claude Code or another CLI tool may launch an authentication URL in the system's default browser.
- A user may want to open a particular website using a specific browser and account.
- A user may need to separate personal and professional browsing environments.

Terminal Auth Router addresses this problem by acting as a centralized browser-routing application.

Instead of immediately opening an external link in the default browser, the application presents a selection interface where the user chooses the browser and, where supported, the browser profile.

The application will initially target macOS, with an architecture that allows future Windows support.

## 2. Product Vision

Build a lightweight, reliable and extensible desktop utility that acts as an intelligent gateway between applications and web browsers.

The application should make browser selection independent of the application that generated the link.

Whether a URL originates from:
- VS Code
- Claude Code CLI
- Terminal applications
- Email clients
- Messaging applications
- Other desktop applications
- External authentication workflows

The user should have a consistent way to select the destination browser and profile.

The long-term vision is to provide a unified browser-routing layer across desktop operating systems.

## 3. Core Objectives

1. Intercept external HTTP and HTTPS links through the operating system's URL-handler mechanism.
2. Display a browser-selection interface whenever a new external URL is received.
3. Discover installed browsers dynamically.
4. Discover available browser profiles where supported.
5. Allow users to select a browser and profile.
6. Launch the original URL in the selected browser and profile.
7. Provide an optional Remember My Choice feature.
8. Provide a persistent macOS menu-bar application.
9. Support authentication workflows initiated by developer tools.
10. Establish a modular architecture for future operating-system and browser integrations.

## 4. Target Users

### Primary users
- Software developers.
- Users working with multiple developer accounts.
- Users operating multiple browser profiles.
- Users using AI development tools.
- Users managing separate personal and professional browsing environments.

### Initial integrations

The first integration targets are:

- Visual Studio Code.
- Claude Code CLI.
- Codex CLI.
- Other terminal-based development tools.

These integrations should work through the operating system's standard URL-opening mechanism wherever possible, without requiring individual modifications to each tool.

## 5. Core Features

### 5.1 System-wide URL interception

The application should register itself as the default HTTP and HTTPS URL handler on macOS.

When another application requests that an external URL be opened, macOS should direct the request to Terminal Auth Router.

The application should:

1. Receive the incoming URL.
2. Validate the URL.
3. Identify the request.
4. Present the browser-selection interface.
5. Wait for the user's selection.
6. Launch the selected browser and profile.
7. Close or minimize the selection interface.

The application must support receiving additional URLs while already running.

**Important limitation:** macOS URL-handler registration intercepts external URL-opening requests. It does not automatically intercept navigation occurring entirely inside an already-open browser. Deeper integration with internal browser navigation may require browser extensions or other browser-specific mechanisms.

### 5.2 Browser discovery

The application should automatically identify supported browsers installed on the computer.

Initial browser targets:

- Google Chrome
- Brave
- Mozilla Firefox
- Safari

Browser discovery should be modular so additional browsers can be introduced without rewriting the routing engine.

Each browser adapter should provide the information required to:
- Identify the browser.
- Locate its executable.
- Determine whether it is installed.
- Discover available profiles where supported.
- Launch the browser with the requested URL and profile.

### 5.3 Browser profile discovery

A browser can have multiple profiles, each potentially signed into different accounts.

The application should identify available profiles dynamically.

For supported browsers, profile information should include:

- Profile identifier.
- Profile display name.
- Browser association.
- Profile directory or native identifier where needed.
- Availability status.

Profile names should be displayed in the selection interface.

The implementation must use browser-supported launch mechanisms rather than relying on profile display names alone.

Safari requires a separate adapter because its profile handling differs from Chromium browsers.

The application must never read, extract, or store browser passwords, cookies, or authentication tokens.

### 5.4 Browser selection interface

When an external URL is received, display a lightweight selection window.

The interface should include:

**A. Incoming URL**

Show the destination domain and, optionally, a shortened URL.

**B. Browser selection**

Display installed and supported browsers.

**C. Profile selection**

Once a browser is selected, display its available profiles.

**D. Remember My Choice**

Provide an optional control allowing the user to save the selected browser and profile.

**E. Open Link**

Launch the URL using the selected configuration.

**F. Cancel**

Cancel the request without opening the link.

The interface should be compact, modern, responsive and consistent with macOS design conventions.

### 5.5 Remember My Choice

The default routing behavior should be Ask Every Time.

Users may optionally select Remember My Choice.

When enabled:
1. Save the selected browser and profile.
2. Use that selection for subsequent requests.
3. Allow the user to change the saved preference.
4. Allow the user to return to Ask Every Time mode.

Remembered preferences should be configurable through application settings.

The application should not silently change a user's saved preference.

### 5.6 Menu-bar application

Terminal Auth Router should run as a lightweight macOS menu-bar application.

The menu-bar interface should provide:

- Open Router.
- Current routing preference.
- Manage browsers.
- Manage settings.
- Reset remembered choice.
- Application information.
- Quit.

The application should not require a permanently open desktop window.

The selection window should appear when a routing request arrives.

### 5.7 Request management

The application should handle multiple incoming URL requests safely.

Requirements:
- Avoid duplicate selection windows.
- Maintain an incoming request queue.
- Preserve each original URL.
- Avoid losing requests during application startup.
- Provide clear cancellation behavior.
- Handle browser launch failures.
- Prevent one failed request from blocking other requests.

### 5.8 Error handling

The application should handle:

- No supported browsers installed.
- No available profiles.
- Browser executable unavailable.
- Invalid URLs.
- Unsupported URL schemes.
- Browser launch failure.
- Invalid remembered browser/profile.
- Interrupted requests.
- Application startup failures.

Errors should be communicated clearly without exposing sensitive URL parameters or authentication information.

## 6. Application Architecture

The application should follow a modular architecture separating the user interface, operating-system integration, browser discovery and routing logic.

### High-level architecture

```text
                  Desktop Applications
                           |
          +----------------+----------------+
          |                |                |
        VS Code         Claude CLI       Other Apps
          |                |                |
          +----------------+----------------+
                           |
                           v
                  macOS URL Handler
                           |
                           v
                  Incoming URL Manager
                           |
                           v
                    Router Engine
                           |
                +----------+----------+
                |                     |
                v                     v
           URL Validator        Request Manager
                |                     |
                +----------+----------+
                           |
                           v
                  Browser Selection UI
                           |
                +----------+----------+
                |                     |
                v                     v
          Browser Manager       Profile Manager
                |                     |
                +----------+----------+
                           |
                           v
                    Browser Launcher
                           |
                           v
                 Selected Browser/Profile
```

### Architectural components

**1. Desktop Application**

Responsible for the application lifecycle, windows, menu-bar integration and frontend communication.

**2. URL Handler**

Responsible for receiving URLs through operating-system integration.

**3. Router Engine**

Responsible for coordinating incoming requests and determining the routing workflow.

**4. Browser Discovery**

Responsible for discovering supported browsers and their installation locations.

**5. Profile Manager**

Responsible for discovering and identifying browser profiles.

**6. Browser Launcher**

Responsible for launching the selected browser with the requested URL and profile.

**7. Preferences Manager**

Responsible for storing user preferences and remembered choices.

**8. Request Manager**

Responsible for managing incoming requests, queueing, cancellation and lifecycle states.

## 7. Technology Stack

### Desktop framework

Tauri 2

Responsibilities:
- Native desktop application.
- Application lifecycle.
- Window management.
- Operating-system integration.
- Menu-bar functionality.
- Secure communication between frontend and backend.

### Frontend

React + TypeScript

Responsibilities:
- Browser selection interface.
- Profile selection.
- Settings.
- Application state.
- User interactions.

### Backend

Rust

Responsibilities:
- URL handling.
- Browser discovery.
- Profile discovery.
- Process launching.
- Operating-system integration.
- Request management.
- Configuration management.

### Styling

Use a modern, lightweight styling system compatible with React and Tauri.

The interface should prioritize native desktop usability, simplicity and responsiveness.

### Configuration storage

Start with local JSON configuration.

SQLite may be introduced later if configuration complexity or application requirements justify it.

### Testing

- Rust unit tests.
- React component tests.
- Integration tests.
- macOS system integration tests.
- Browser discovery tests.
- URL-routing tests.
- End-to-end authentication workflow tests.

## 8. Proposed Project Structure

```text
terminal-auth-router/
│
├── apps/
│   └── desktop/
│       │
│       ├── src/
│       │   ├── components/
│       │   │   ├── BrowserSelector/
│       │   │   ├── ProfileSelector/
│       │   │   ├── RequestPreview/
│       │   │   └── RememberChoice/
│       │   │
│       │   ├── pages/
│       │   │   ├── Router/
│       │   │   └── Settings/
│       │   │
│       │   ├── hooks/
│       │   ├── services/
│       │   ├── types/
│       │   └── App.tsx
│       │
│       └── src-tauri/
│           ├── src/
│           │   ├── main.rs
│           │   ├── url_handler.rs
│           │   ├── router.rs
│           │   ├── browser_discovery.rs
│           │   ├── profile_manager.rs
│           │   ├── browser_launcher.rs
│           │   ├── request_manager.rs
│           │   ├── preferences.rs
│           │   └── lib.rs
│           │
│           ├── capabilities/
│           └── tauri.conf.json
│
├── packages/
│   └── shared/
│       ├── types/
│       └── validation/
│
├── docs/
│   ├── architecture.md
│   ├── browser-integration.md
│   ├── url-routing.md
│   ├── security.md
│   └── development-roadmap.md
│
├── tests/
│
├── README.md
├── CONTRIBUTING.md
└── LICENSE
```

This is the proposed structure. Adjust it where implementation requirements justify a better design, but preserve clear separation of responsibilities.

## 9. Data Models

### Browser

A browser record should contain:

- ID.
- Name.
- Browser type.
- Executable location.
- Installation status.
- Profile support status.

### Browser Profile

A profile record should contain:

- ID.
- Browser ID.
- Profile identifier.
- Display name.
- Profile location or native identifier.
- Availability status.

### Routing Request

A routing request should contain:

- Request ID.
- Original URL.
- Source application where available.
- Timestamp.
- Request status.

### User Preferences

Initial configuration:

```json
{
  "preferences": {
    "routingMode": "ask",
    "rememberChoice": false,
    "defaultBrowser": null,
    "defaultProfile": null
  },
  "security": {
    "allowHttp": true,
    "allowHttps": true,
    "logUrls": false
  }
}
```

The data model may evolve as development progresses.

## 10. URL Handling and Authentication

Authentication workflows are a major use case for this application.

Examples include:
- Google OAuth.
- GitHub authentication.
- Microsoft authentication.
- OpenAI authentication.
- Claude authentication.
- Other third-party authentication providers.

The router must preserve the original URL, including query parameters and fragments.

It must also distinguish external navigation requests from callback requests.

### OAuth callback handling

Some authentication workflows redirect the browser to a localhost callback or a custom application URI.

These callbacks must not be treated as ordinary external browsing requests.

The application must establish safe routing rules to avoid interrupting authentication completion.

The initial implementation should support standard HTTP and HTTPS links while maintaining a clear extension point for custom URI schemes.

## 11. Security Requirements

Security is a core requirement.

The application will potentially handle authentication URLs containing sensitive information.

Requirements:

1. Never store authentication tokens.
2. Never extract browser cookies.
3. Never access browser passwords.
4. Avoid logging complete URLs.
5. Validate incoming URL schemes.
6. Reject unsupported protocols.
7. Use safe process-launching APIs.
8. Avoid shell-command interpolation.
9. Restrict frontend/backend communication.
10. Store configuration locally.
11. Avoid unnecessary network communication.
12. Handle malformed or potentially malicious URLs safely.

The application should work locally without requiring a cloud account or external backend.

## 12. Operating System Strategy

### Phase 1: macOS

The first release targets macOS.

Implementation should include:
- Default HTTP/HTTPS handler registration.
- URL event handling.
- Menu-bar integration.
- Browser discovery.
- Profile discovery.
- Browser launching.
- Local configuration.
- Application packaging.

### Phase 2: Windows

Future Windows support should introduce a separate operating-system integration layer.

Potential functionality:
- Default HTTP/HTTPS protocol handler registration.
- Windows URL activation.
- Browser discovery.
- Profile discovery.
- Process launching.
- Windows system-tray integration.

The routing engine, shared data models and frontend should remain reusable wherever practical.

## 13. Browser Extensions and Advanced Integration

System-level URL interception cannot capture every navigation performed inside an already-running browser.

For example, clicking a login button that navigates within the current tab may never invoke macOS Launch Services.

This creates a separate advanced integration requirement.

Future browser extensions may allow:
- Intercepting selected in-browser navigation.
- Sending navigation requests to the desktop application.
- Applying routing preferences.
- Opening links in other browser profiles.
- Supporting deeper authentication workflows.

Browser extensions should be optional integrations, not a prerequisite for the initial desktop application.

Any extension must have narrowly scoped permissions and must not collect browsing history unnecessarily.

## 14. Development Roadmap

Development should proceed incrementally, with each phase producing a working and testable component.

### Phase 1 — Project Foundation

- Initialize the Tauri 2 application.
- Configure React and TypeScript.
- Establish the Rust backend.
- Create the modular project structure.
- Configure testing and linting.
- Build the initial application shell.

**Deliverable:** Running desktop application.

### Phase 2 — Browser Discovery

- Detect installed browsers.
- Identify executable locations.
- Discover browser profiles.
- Normalize browser and profile information.
- Handle unsupported browsers.

**Deliverable:** Working browser and profile discovery.

### Phase 3 — Browser Selection UI

- Build browser selector.
- Build profile selector.
- Display incoming URL information.
- Add Remember My Choice.
- Add Cancel and Open Link actions.

**Deliverable:** Functional browser-selection interface.

### Phase 4 — URL Interception

- Register macOS URL handlers.
- Receive external URLs.
- Validate incoming requests.
- Handle application startup and already-running states.
- Implement request queueing.

**Deliverable:** External URLs reach the application.

### Phase 5 — Browser Routing

- Launch selected browsers.
- Launch selected profiles.
- Pass original URLs.
- Handle errors.
- Implement remembered preferences.

**Deliverable:** Complete external URL-routing workflow.

### Phase 6 — Menu-bar Integration

- Implement persistent menu-bar icon.
- Add quick access to the router.
- Add settings.
- Add preference controls.
- Implement startup behavior.

**Deliverable:** Background desktop utility.

### Phase 7 — Developer Workflow Testing

Test with:
- VS Code.
- Claude Code CLI.
- Codex CLI.
- Terminal-based authentication.
- Email and messaging applications.
- External website links.

**Deliverable:** Verified developer and general desktop workflows.

### Phase 8 — Advanced Features

- Browser extension integrations.
- Internal browser navigation support.
- Advanced routing rules.
- Additional browser support.
- Windows compatibility.

**Deliverable:** Extensible multi-platform routing utility.

## 15. Acceptance Criteria

The initial release should not be considered complete until the following conditions are satisfied.

### Browser discovery
- Installed supported browsers are detected.
- Browser profiles are discovered where supported.
- Missing browsers do not crash the application.

### URL interception
- External HTTP links are received.
- External HTTPS links are received.
- Original URLs are preserved.
- Additional requests are handled safely.

### Browser selection
- Users can select a browser.
- Users can select a profile.
- Users can open the original URL.
- Users can cancel a request.

### Remembered preferences
- Default behavior asks every time.
- Users can remember their selection.
- Saved preferences persist after restarting.
- Users can reset saved preferences.

### System integration
- Application can run in the menu bar.
- Application can receive requests while already running.
- Browser launching works with the selected profile.
- Authentication workflows are not broken by callback interception.

### Security
- Authentication URLs are not unnecessarily logged.
- Credentials and cookies are never accessed.
- URL validation is enforced.
- Process launching is implemented safely.

## 16. Development Guidelines for AI Coding Agents

This project will be developed using VS Code and Claude Code CLI, with AI assistance throughout implementation.

All development agents must follow these guidelines.

### Engineering approach

1. Inspect the existing codebase before making changes.
2. Understand the existing architecture before introducing new abstractions.
3. Implement one logical feature at a time.
4. Prefer modular, maintainable code.
5. Avoid unnecessary dependencies.
6. Use TypeScript types and Rust types consistently.
7. Implement proper error handling.
8. Write tests alongside functionality.
9. Keep documentation synchronized with implementation.
10. Never claim a feature is complete without verifying it.

### Implementation discipline

- Do not build the entire application in one large implementation.
- Do not introduce placeholder implementations that appear functional.
- Do not silently bypass operating-system restrictions.
- Do not assume all browsers handle profiles identically.
- Do not hardcode browser installations or profile paths.
- Do not weaken security to make an integration work.
- Record architectural changes in documentation.

### Progress tracking

Maintain a development progress document recording:

- Completed features.
- Features currently being implemented.
- Pending features.
- Known issues.
- Technical decisions.
- Tests performed.
- Outstanding limitations.

Each completed milestone must include verification evidence.

## 17. Initial Development Priorities

The first implementation session should concentrate on establishing the technical foundation.

Do not begin by building every feature simultaneously.

Recommended first tasks:

1. Initialize the Tauri 2 + React + TypeScript application.
2. Establish the Rust backend architecture.
3. Verify the application builds and runs on macOS.
4. Implement browser discovery.
5. Implement profile discovery.
6. Verify browser launching with a specified profile.
7. Begin system URL-handler integration.

This sequence allows us to verify the most important technical assumptions early.

## 18. Product Definition

Terminal Auth Router is not intended to become another full-featured web browser, password manager, authentication provider or browser synchronization service.

Its responsibility is focused:

**Receive external web links, give users control over their browser and profile selection, and reliably open those links in the chosen destination.**

The product should remain lightweight, local-first, secure and extensible.

---

## Conclusion

Terminal Auth Router aims to solve a relatively small but recurring problem in modern desktop computing: losing control over which browser and account handles a particular link.

By combining operating-system URL handling, browser discovery, profile management and a lightweight selection interface, the application will provide a consistent routing experience across desktop applications.

The initial goal is a reliable macOS application, with a clear architectural path toward Windows support and deeper browser integration.

**Development principle: Build a dependable routing engine first, then expand the user experience and integrations around it.**
