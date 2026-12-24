// Everything the resume says, newest first. Facts come from the October 2026 resume; results keep
// their sample size, interval or limit beside them. Plain statements only: no rankings, no adjectives
// about the work. `uses` names skills from `skills` below: it draws the threads, so list only what the
// work really used. `fact` is what a closed project row shows. A project's `key` is its slug on the site.
export const sections = [
  {
    title: "Experience",
    items: [
      {
        key: "wildfire", title: "Graduate Research Assistant", place: "Wildfire Interdisciplinary Research Center, WPI", dates: "Mar 2026 to present", uses: [],
        points: [
          "Develops data pipelines that combine four public geospatial sources (LANDFIRE fuels and topography, GridMet weather, HRRR wind fields, and Overture Maps buildings) into inputs for Monte Carlo fire simulations in FARSITE.",
          "Derives burn-probability, flame-length, and fireline-intensity maps from the simulation outputs, and validates them against historical California fire perimeters.",
        ],
      },
      {
        key: "lead", title: "Lead Software Engineer, AI/ML (Tech Lead)", place: "xLM Continuous Validation", dates: "Nov 2023 to Jul 2025",
        uses: ["LangGraph", "CrewAI", "PyTorch", "FastAPI", "PostgreSQL", "MongoDB", "Azure", "Docker", "Kubernetes", "CI/CD", "vLLM", "Selenium"],
        points: [
          "Served as technical lead and architect of Manava, a platform that automates documentation and testing in pharmaceutical software validation, from inception to version 2.0.0. It was deployed on-premises at four client manufacturing facilities and used internally for 21 CFR Part 11 validation.",
          "Implemented LangGraph and CrewAI agents that draft user requirements, test strategies, and IQ/OQ/PQ reports, and computer-use agents that execute the tests on Azure Container Apps and Selenium Grid.",
          "Contributed to the customer interface, FastAPI services, PostgreSQL and MongoDB storage, and GPU inference with PyTorch and vLLM. Releases used Azure DevOps, Docker, and Kubernetes.",
          "Collected requirements from product, quality assurance, regulatory, and leadership groups, conducted pre-sales demonstrations, and wrote the team’s procedures for AI tools, releases, and validation.",
        ],
        project: "manava",
      },
      {
        key: "sdet2", title: "Software Development Engineer in Test II", place: "xLM Continuous Validation", dates: "Sep 2022 to Oct 2023",
        uses: ["C#/.NET", "Selenium", "Appium", "WinAppDriver", "Playwright", "SpecFlow", "Azure", "CI/CD"],
        points: [
          "Maintained xLMCore, an internal C# toolkit built on Selenium, Appium, and WinAppDriver, which engineers used to construct client validation libraries. It executed tests and generated IQ/OQ/PQ reports. Published each release from version 0.0.4 to 4.0.0 through Azure Artifacts.",
          "Integrated Jira and Azure DevOps for test tracking and traceability, and constructed test frameworks with Selenium, Playwright, and SpecFlow, including API tests run in continuous integration.",
        ],
      },
      {
        key: "sdet1", title: "Software Development Engineer in Test I", place: "xLM Continuous Validation", dates: "Jul 2021 to Aug 2022",
        uses: ["C#/.NET", "Selenium", "Appium", "Postman", "SpecFlow", "Power BI"],
        points: ["Automated validation tests for enterprise applications, including Veeva, Sage, and Rhythm, with Selenium, Appium, and Postman. Constructed Power BI reports of test execution."],
      },
    ],
  },
  {
    title: "Education",
    items: [
      {
        key: "masters", title: "M.S. in Data Science", place: "Worcester Polytechnic Institute", dates: "Aug 2025 to May 2027 (expected)",
        uses: ["Python", "PyTorch", "Flask", "Next.js", "REST APIs", "SLURM"], // what its eight projects used
        points: ["GPA 4.00 of 4.00. Coursework includes statistical methods for machine learning, computational statistics, big data analytics and management, natural language processing, machine learning operations, and responsible artificial intelligence."],
      },
      {
        key: "bachelors", title: "B.S. in Applied Statistics and Analytics", place: "NMIMS, Mumbai", dates: "Jul 2017 to May 2021", uses: ["Python", "Selenium", "FastAPI"],
        points: ["Narsee Monjee Institute of Management Studies. Coursework includes time series analysis, multivariate statistics, financial risk modeling, and data science."],
      },
    ],
  },
  {
    title: "Projects",
    items: [
      { key: "secalign", title: "Quantization of a Prompt-Injection Defense", fact: "Team of five, one 8B model", dates: "Oct to Dec 2026", uses: ["Python", "PyTorch", "SLURM"], points: ["A team study of Meta-SecAlign-8B at 8, 4, and about 1 bit per weight, scored on 14,042 MMLU questions and 120 matched prompt-injection cases. INT8 reduced peak scoring memory by 42.5%, with a change in accuracy of -0.39 points (95% interval, -0.93 to 0.09). At about 1 bit the model followed 0 embedded requests, but also only 1 of 120 trusted ones."] },
      { key: "tapereader", title: "Language-Model Trading Agent", fact: "Paper account, one live week", dates: "Oct to Nov 2026", uses: ["Python", "PyTorch"], points: ["Qwen2.5-1.5B with a LoRA adapter accepts or declines trades proposed by a fixed rule. On held-out dates it reproduced 94% of the rule’s trades. In one live week on a paper account (12 trades, two closed by hand) the account changed by -1.43%. In a 20-day backtest it performed below the rule alone."] },
      { key: "driver-verif", title: "Driver Verification from GPS Trajectories", fact: "88.6% on 100 unseen drivers", dates: "Apr 2026", uses: ["Python", "PyTorch", "SLURM"], points: ["A Siamese convolutional and Transformer network, trained on 150,000 trajectory pairs, judges whether two trips share a driver. Test accuracy on 100 unseen drivers: 88.6%."] },
      { key: "spgd", title: "Steepest Perturbed Gradient Descent", fact: "3.78 points over control, three runs", dates: "Apr 2026", uses: ["Python", "PyTorch"], points: ["Five optimizers compared under paired seeds. On CIFAR-10 the method exceeded a random-perturbation control by a mean of 3.78 percentage points over three runs. Adam remained strongest on well-conditioned problems."] },
      { key: "param-golf", title: "Ablation Study of Language Models under 16 MB", fact: "46 controlled experiments", dates: "Apr 2026", uses: ["Python", "PyTorch"], points: ["46 controlled experiments on small Transformer models. INT8 quantization preserved more quality than INT6 or INT4. Lowest loss within the limit: 1.2147 bits per byte."] },
      { key: "github-estimator", title: "GitHub Account Population Estimate", fact: "214.1 million valid accounts", dates: "Feb 2026", uses: ["Python", "Next.js", "REST APIs"], points: ["A stratified random sample of 16,000 from 261.7 million account IDs. Estimate: 214.1 million valid accounts (95% bootstrap interval, 212.5 to 215.7 million)."] },
      { key: "olist", title: "Customer Segmentation, Olist E-Commerce Data", fact: "74,680 customers, six segments", dates: "Dec 2025", uses: ["Python"], points: ["K-means clustering of 74,680 customers on seven behavioural features. Six segments, silhouette score 0.607. 85% of customers purchased once."] },
      { key: "cats", title: "Anomaly Detection in Industrial Sensor Data", fact: "XGBoost, LSTM, autoencoders", dates: "Oct to Dec 2025", uses: ["Python", "Flask"], points: ["Statistical features, XGBoost, LSTM, and autoencoder models for multivariate time series, served through a Flask API."] },
      { key: "sentiment", title: "News Sentiment and Intraday Price Signals", fact: "Backtest only", dates: "Feb to Mar 2021", uses: ["Python", "Selenium", "FastAPI"], points: ["Financial headlines classified with a fine-tuned BERT model and combined with technical indicators. Mean daily return in a backtest: 2.6%. Not evaluated in live trading."] },
    ].map((item) => ({ ...item, project: item.key })),
  },
];

export const skills = [
  { area: "Languages", list: ["Python", "C#/.NET", "Java", "SQL", "Bash"] },
  { area: "Machine learning and agents", list: ["PyTorch", "LangGraph", "CrewAI", "RAG", "Claude Code", "Codex", "Hermes Agent", "n8n"] },
  { area: "Web, APIs, and data", list: ["FastAPI", "Flask", "Next.js", "REST APIs", "PostgreSQL", "MongoDB", "Redis", "Power BI"] },
  { area: "Cloud and infrastructure", list: ["Azure", "AWS", "Docker", "Kubernetes", "CI/CD", "Git", "vLLM", "SLURM"] },
  { area: "Testing", list: ["Selenium", "Playwright", "Appium", "WinAppDriver", "SpecFlow", "Postman", "PyTest"] },
];

export const items = sections.flatMap((section) => section.items);
export const usedSkills = new Set(items.flatMap((item) => item.uses));

// One thread per item and skill area it touches.
export const threads = items.flatMap((item) => skills.flatMap(({ area, list }) => {
  const shared = list.filter((skill) => item.uses.includes(skill));
  return shared.length ? [{ id: `${item.key}|${area}`, item: item.key, area, skills: shared }] : [];
}));
