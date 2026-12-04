# AGENT HYPO

### AI-Powered Statistical Research & Hypothesis Testing Agent

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white)
![SciPy](https://img.shields.io/badge/SciPy-0054A6?logo=scipy&logoColor=white)
![Gemini API](https://img.shields.io/badge/Gemini_API-4285F4?logo=google&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=node.js&logoColor=white)

**Natural Language Interaction | Agentic AI | Statistical Analytics | Automated Reporting**

---

## Project Overview

AGENT HYPO is an AI-powered statistical research application that transforms natural language research questions into automated statistical analysis, interactive visualizations, and professional research reports.

The application integrates Google Gemini with a deterministic Python and SciPy statistical engine, ensuring that AI-driven automation does not compromise statistical accuracy, transparency, or reproducibility.

Unlike traditional statistical calculators, AGENT HYPO enables users to describe research questions in everyday language. The agent identifies relevant parameters, selects an appropriate statistical test, executes Python calculations, and interprets the verified results.

**Independently developed by Jiming (Jimmy) Sun using AI-assisted development tools for an MBA Business Analytics course group demonstration at the Goodman School of Business, Brock University.**

## Application Preview

![AGENT HYPO Dashboard](screenshots/dashboard.png)

*Full-width, three-panel analytical dashboard integrating conversational AI, Python statistical analysis, interactive visualization, and research conclusions.*

## Key Features

### Intelligent AI Interaction

- Natural language research question processing
- Automatic statistical parameter extraction
- Context-aware hypothesis test selection
- Automatic identification of hypothesis direction
- Clarification of missing or ambiguous information
- Conversational follow-up analysis

### Statistical Analysis

- One-sample T-tests and Z-tests
- Right-tailed, left-tailed, and two-tailed hypothesis testing
- Automatic null and alternative hypothesis formulation
- Standard error, test statistic, and degrees of freedom calculation
- P-value and critical value calculation
- Deterministic hypothesis decisions
- Technical and practical research conclusions

### Visualization & Reporting

- Dynamic T-distribution and Z-distribution charts
- Rejection region visualization
- Critical value and observed statistic indicators
- Off-scale indicators for extreme statistical values
- Scientific notation for extremely small p-values
- Automated PDF, TXT, and JSON export
- Professional research reports with embedded statistical charts

### Application Engineering

- Gemini API integration and function calling
- Two-stage agentic handoff
- Automatic Python dependency initialization
- Python virtual environment management
- Runtime health checks
- API retry and fallback mechanisms
- Cross-account runtime compatibility
- Input validation and error handling
- Responsive and resizable three-panel dashboard

## System Architecture

AGENT HYPO separates AI-driven interaction from deterministic statistical computation through a two-stage agentic handoff.

```mermaid
flowchart TD
    A[User Research Question] --> B[Gemini API]
    B --> C[Parameter Extraction and Test Selection]
    C --> D{Inputs Complete and Clear?}
    D -->|No| E[Request Clarification]
    E --> A
    D -->|Yes| F[Handoff 1: Function Calling]
    F --> G[Python and SciPy Statistical Engine]
    G --> H[Statistical Calculations and Decisions]
    H --> I[Handoff 2: Verified Python JSON]
    I --> J[Gemini Interpretation]
    H --> K[Statistical Visualization]
    J --> L[Research Conclusions]
    K --> M[Interactive Dashboard]
    L --> M
    M --> N[PDF / TXT / JSON Export]
```

### Division of Control

| Component | Responsibilities |
|---|---|
| Gemini AI | Natural language understanding, parameter extraction, test selection, and interpretation |
| Python & SciPy | Statistical calculations, validation, p-values, critical values, and hypothesis decisions |
| Node.js | Runtime orchestration, API integration, function execution, and dependency management |
| React & TypeScript | User interaction, dashboard presentation, visualization, and reporting |

All statistical calculations and hypothesis decisions remain under deterministic Python control. Gemini supports intelligent user interaction and interpretation during runtime.

This approach reduces the risk of AI-generated statistical inaccuracies while maintaining the flexibility of natural language interaction.

## Example Research Scenario

### Public Health Research

Suppose a hypothetical survey of 300 adults in St. Catharines, Ontario, identifies 45 daily smokers.

These smokers consume an average of 12 cigarettes per day, with a median of 10 and a sample standard deviation of 6. The population standard deviation is unknown.

The research question is:

> At the 5% significance level, is there sufficient evidence that daily smokers in St. Catharines smoke more than 10 cigarettes per day on average?

Without requiring the user to explicitly specify the statistical method, AGENT HYPO automatically:

1. Identifies the relevant sample size of 45 instead of 300.
2. Distinguishes the sample mean from the median.
3. Identifies the research objective and hypothesis direction.
4. Selects a right-tailed one-sample T-test.
5. Executes the Python statistical engine.
6. Generates verified statistical results.
7. Produces technical and practical conclusions.
8. Visualizes the distribution and rejection region.

### Statistical Results

| Statistical Metric | Result |
|---|---:|
| Sample Size | 45 |
| Sample Mean | 12 |
| Hypothesized Mean | 10 |
| Sample Standard Deviation | 6 |
| Standard Error | 0.894427 |
| T-statistic | 2.236068 |
| Degrees of Freedom | 44 |
| P-value | 0.015234 |
| Critical Value | 1.680230 |
| Significance Level | 0.05 |
| Technical Outcome | Reject H₀ |

**Practical Outcome:** Assuming an appropriate and representative sample, the hypothetical data provide sufficient statistical evidence that daily smokers consume more than 10 cigarettes per day on average.

## Statistical Visualization

![Hypothesis Testing Visualization](screenshots/hypothesis-testing.png)

*Dynamic statistical distribution visualization showing the calculated test statistic, critical value, rejection region, and hypothesis decision.*

The visualization is based on verified Python and SciPy results rather than AI-generated numerical estimates.

## Automated PDF Reporting

![Automated PDF Report](screenshots/pdf-report.png)

*Automatically generated research report containing input parameters, hypotheses, statistical results, distribution charts, and research conclusions.*

The application supports three downloadable report formats:

| Format | Purpose |
|---|---|
| PDF | Professional research reports with embedded visualizations |
| TXT | Readable statistical results and interpretations |
| JSON | Structured results for further analysis and system integration |

## Technology Stack

| Technology | Application |
|---|---|
| Python | Statistical computation and input validation |
| SciPy | Statistical distributions and hypothesis testing |
| NumPy | Numerical computation |
| Google Gemini API | Natural language understanding and AI interpretation |
| Function Calling | Agentic workflow and Python task execution |
| React | Interactive frontend development |
| TypeScript | Application logic and type safety |
| Node.js | Server-side orchestration |
| Express | Backend API development |
| FastAPI | Optional standalone Python backend |
| Vite | Frontend development and build environment |
| Tailwind CSS | Responsive interface design |
| jsPDF | Automated PDF report generation |
| Google AI Studio | AI-assisted application development |
| GitHub | Version control and source code management |

## Technical Challenges & Solutions

During development, several technical and operational challenges were identified and addressed.

| Challenge | Implemented Solution |
|---|---|
| Potential AI-generated statistical inaccuracies | Separated deterministic Python calculations from AI interpretation |
| Gemini API 503 service errors | Implemented automatic retries and compatible fallback model handling |
| Missing SciPy in shared application environments | Developed automatic Python dependency detection and initialization |
| Runtime environment portability | Implemented isolated Python environments and dependency health checks |
| Cross-account execution failures | Introduced portable environment management and tested using a separate Google account |
| Complex statistical input requirements | Enabled natural language parameter extraction and automatic test selection |
| Invalid sample sizes and standard deviations | Implemented structured input validation and error handling |
| Extremely small p-values | Applied scientific notation to prevent misleading zero-value displays |
| Extreme test statistics | Implemented off-scale visualization indicators |
| Unsynchronized dashboard results | Introduced independent panel scrolling and result synchronization |
| Manual research reporting | Automated report generation with embedded statistical visualizations |

### Key Engineering Achievement: Runtime Portability

The application initially worked in the original Google AI Studio development environment but encountered missing Python dependencies when accessed through another Google account.

To address this issue, I implemented an automatic environment initialization mechanism that:

- Detects the available Python interpreter.
- Checks required numerical and statistical dependencies.
- Creates an isolated Python environment when necessary.
- Automatically installs missing dependencies where supported.
- Performs genuine runtime health checks.
- Prevents unnecessary repeated dependency installation.
- Provides clear initialization and error status indicators.
- Supports an optional external Python backend.

Successful cross-account testing demonstrated that the application could operate beyond its original development environment without requiring users to manually install SciPy.

## Testing & Validation

Functional testing covered statistical accuracy, user interaction, application reliability, and environment compatibility.

| Test Scenario | Validation |
|---|---|
| Right-tailed T-test | Correct hypothesis direction and decision |
| Left-tailed T-test | Correct directional p-value |
| Two-tailed T-test | Correct two-sided probability |
| One-sample Z-test | Correct selection when population SD is known |
| Custom research scenarios | Dynamic parameter extraction and calculation |
| Invalid sample size | Correct validation and error handling |
| Extreme statistical values | Scientific notation and off-scale visualization |
| Agentic workflow | Runtime Gemini-to-Python-to-Gemini handoffs |
| Cross-account execution | Successful execution in a separate account |
| Dashboard synchronization | Consistent display of the latest analytical results |
| Session reset | Restoration of the initial application state |

Testing emphasized the separation of deterministic statistical computation from AI-generated explanations.

## My Contributions

I independently designed, developed, integrated, and tested AGENT HYPO using AI-assisted development tools.

My individual contributions included:

### Business & Functional Analysis

- Translating academic statistical requirements into functional software specifications
- Identifying user needs and analytical workflows
- Defining business rules and statistical decision logic
- Designing intuitive research interaction scenarios
- Establishing functional acceptance criteria

### System Design & Development

- Designing the agentic system architecture
- Developing the two-stage AI-to-Python handoff
- Engineering prompts and runtime instructions
- Adapting and extending instructor-provided Python statistical reference code
- Integrating Gemini API and function calling
- Designing the three-panel analytical dashboard
- Implementing interactive statistical visualizations
- Developing automated report generation

### Testing & Technical Problem Solving

- Conducting functional testing and statistical validation
- Troubleshooting Gemini API service errors
- Implementing retry and fallback mechanisms
- Resolving missing Python dependency issues
- Designing automatic runtime environment initialization
- Testing cross-account compatibility
- Improving input validation and error handling
- Managing source code and project versions through GitHub

## Design Principles

**Automate when clear. Clarify when necessary.**

The application was designed around the following principles:

- Maintain deterministic control over statistical decisions.
- Separate AI interpretation from mathematical computation.
- Preserve user control over research objectives.
- Automate clearly defined analytical tasks.
- Request clarification when essential information is missing.
- Prioritize accuracy, transparency, and reproducibility.
- Make statistical analysis accessible to non-technical users.
- Design reusable and maintainable analytical components.

## Potential Business Applications

AGENT HYPO demonstrates how Agentic AI and statistical analytics can support evidence-based decision-making across multiple business domains.

| Business Domain | Example Application |
|---|---|
| Banking & Finance | Financial performance benchmarking |
| Customer Analytics | Customer spending and behaviour analysis |
| Business Operations | Operational efficiency evaluation |
| Human Resources | Employee performance and satisfaction research |
| Marketing | Consumer research and market benchmarking |
| Manufacturing | Quality control and process evaluation |
| Public Sector | Policy evaluation and public health research |
| Risk Management | Statistical assessment of risk indicators |

## Project Structure

```text
AGENT-HYPO-AI/
├── python_backend/
│   ├── hyp_test_tool2.py
│   ├── hyp_test_tool3_agent_v2.py
│   ├── agent_adapter.py
│   ├── viz_helper.py
│   ├── main.py
│   └── requirements.txt
├── src/
│   ├── components/
│   ├── types/
│   ├── utils/
│   └── App.tsx
├── screenshots/
│   ├── dashboard.png
│   ├── hypothesis-testing.png
│   └── pdf-report.png
├── public/
├── pythonEnvManager.ts
├── server.ts
├── package.json
├── .env.example
└── README.md
```

## Getting Started

### Prerequisites

- Node.js compatible with the project's dependencies
- npm
- Python 3
- A valid Google Gemini API key
- Internet access for API requests and dependency installation

### Local Development

Clone the repository:

```bash
git clone https://github.com/jmsun81-FLY/AGENT-HYPO-AI.git
cd AGENT-HYPO-AI
```

Install the application dependencies:

```bash
npm install
```

Create a local `.env` file based on `.env.example` and configure your Gemini API key:

```env
GEMINI_API_KEY=your_api_key_here
```

Start the development server:

```bash
npm run dev
```

Open the local application using the URL displayed in the terminal.

The Python environment manager is designed to initialize the required statistical dependencies automatically where the runtime environment permits.

For alternative Python backend configurations, refer to the [Python Backend Guide](python_backend/README.md).

Never commit API keys or other credentials to the repository.

## Future Development

AGENT HYPO is designed as a reusable statistical analysis module for broader AI-powered research applications.

Potential future enhancements include:

- Descriptive statistics
- Regression analysis
- Decision tree analysis
- Multi-dataset research workflows
- Automated data collection and variable identification
- Enterprise research report generation
- Enhanced analytical dashboards
- Integration with broader business intelligence platforms

## Developer

**Jiming (Jimmy) Sun**

MBA — Business Analytics  
Goodman School of Business  
Brock University, Canada

### Professional Focus

Business Analytics | Business Systems Analysis | Agentic AI | Process Automation | Data Analytics | Digital Transformation

## Acknowledgements

The application extends instructor-provided statistical reference code and was developed for an MBA course group demonstration.

Application development was supported by generative AI and AI-assisted coding tools.

## Disclaimer

This application is intended for educational, research, and portfolio demonstration purposes.

Example research scenarios use hypothetical data and should not be interpreted as actual population statistics. Statistical conclusions depend on sampling methods, data quality, and applicable statistical assumptions.

Third-party and instructor-provided materials remain subject to their respective ownership and usage rights.

---

**AGENT HYPO — Connecting Artificial Intelligence with Reliable Statistical Analysis.**
