// Everything the portfolio page says. Facts come from the November 2026 resume and Shyam's
// public repos.

export const heroContent = {
  role: "AI engineer and data scientist",
  place: "Worcester, MA",
  timeZone: "America/New_York", // for the local time pinned in the footer
  intro: "I studied applied statistics for my bachelor's, then spent four years at xLM Continuous Validation. I started out writing test automation and ended up tech lead on Manava, an AI platform that writes the validation documents and runs the tests pharma teams used to do by hand. Now I'm doing a master's in data science at WPI and working at its wildfire research center.",
  portrait: "portrait-shyam-patadia.jpg",
  resumeHref: "resume.html",
  emailHref: "mailto:shyampatadia22@gmail.com",
  socialLinks: [
    { label: "GitHub", href: "https://github.com/shyampatadia" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/shyampatadia/" },
  ],
};

export const aboutContent = {
  story: [
    "At xLM, building Manava was only half the job. The other half was working out what to build: taking requests from product, QA, regulatory, and leadership, turning them into a roadmap, and running demos for clients before they bought.",
    "Manava runs on-prem at four client manufacturing sites. We weren't on-site, but we worked with each client to roll out the QMS across their organization, and xLM uses it for its own 21 CFR Part 11 validation.",
  ],
  quickFacts: [
    { label: "Based in", value: "Worcester, MA" },
    { label: "Studied", value: "Bachelor's in applied statistics, master's in data science at WPI" },
    { label: "Languages", value: "English, Hindi, Gujarati" },
  ],
  // The work that is not a tool, shown as the last card on the Skills page.
  beyondTools: [
    {
      label: "Working with clients",
      detail:
        "Turning requests from product, QA, regulatory, and leadership into a roadmap, running pre-sales demos, and helping four client sites roll out the QMS across their organization.",
    },
    {
      label: "Regulated software",
      detail: "21 CFR Part 11 and GxP validation: URS documents, IQ/OQ/PQ reports, traceability, and the SOPs that go with them.",
    },
    {
      label: "Research",
      detail: "Controlled experiments and ablations, paired-seed comparisons, bootstrap confidence intervals, and inputs for Monte Carlo fire simulation.",
    },
  ],
};

export const experienceContent = [
  {
    org: "WPI Wildfire Interdisciplinary Research Center",
    logo: "wpi",
    meta: "Worcester, Massachusetts",
    roles: [
      {
        title: "Graduate Research Assistant",
        start: "2026-03",
        end: null,
        range: "Mar 2026 to now",
        summary: "I build the data pipelines behind Monte Carlo wildfire simulations and turn what they produce into risk maps.",
        achievements: [
          "Combine four public geospatial sources (LANDFIRE fuels and topography, GridMet weather, HRRR wind fields, Overture Maps buildings) into inputs for fire simulations in FARSITE.",
          "Turn the simulation outputs into burn-probability, flame-length, and fireline-intensity maps, checked against historical California fire perimeters.",
        ],
        technologies: [],
        figure: { slug: "wildfire", label: "Monte Carlo wildfire simulation" },
      },
    ],
  },
  {
    org: "xLM Continuous Validation",
    logo: "xlm",
    meta: "Jacksonville, Florida · 2021 to 2025",
    roles: [
      {
        title: "Lead Software Engineer, AI/ML (Tech Lead)",
        start: "2023-11",
        end: "2025-07",
        range: "Nov 2023 to Jul 2025",
        summary:
          "Tech lead and architect on Manava, from its first version to v2.0.0. Half of it was building; the other half was working out what to build with the people who would use it.",
        achievements: [
          "Took requests from product, QA, regulatory, and leadership, turned them into the roadmap, and ran the pre-sales demos for clients.",
          "Manava runs on-prem at four client manufacturing sites. We worked with each client remotely to roll out the QMS across their organization.",
          "Built LangGraph and CrewAI agents that write and update URS documents, define test strategies, and draft IQ/OQ/PQ reports, plus a computer-use agent that runs the tests on Azure Container Apps and Selenium Grid infrastructure I designed.",
          "Worked across the stack: the customer-facing UI, FastAPI services, PostgreSQL and MongoDB, and GPU inference with PyTorch and vLLM, shipped through Azure DevOps CI/CD with Docker and Kubernetes.",
          "Worked on cutting build times for the Manava and xLMCore packages, and wrote the team's SOPs for AI-tool use, version control, releases, and validation practice.",
        ],
        technologies: ["LLMs & VLMs", "LangGraph", "CrewAI", "FastAPI", "PostgreSQL", "MongoDB", "PyTorch", "vLLM", "Azure", "Selenium", "Docker", "Kubernetes", "Azure DevOps", "CI/CD Pipelines"],
        link: { section: "projects", slug: "manava", label: "See Manava" },
      },
      {
        title: "SDET II",
        start: "2022-09",
        end: "2023-10",
        range: "Sep 2022 to Oct 2023",
        summary: "Sole maintainer of xLMCore, the C# SDK engineers across the company used to build client validation libraries before Manava.",
        achievements: [
          "xLMCore wrapped Selenium, Appium, and WinAppDriver, ran the test execution, and generated the IQ/OQ/PQ and test reports. I published every release from v0.0.4 to v4.0.0 through Azure Artifacts.",
          "Connected Jira and Azure DevOps so test runs were tracked and traceable in one place.",
          "Built test automation frameworks with Selenium, Playwright, and SpecFlow, plus API tests that ran in CI.",
        ],
        technologies: ["C#/.NET", "Selenium", "Appium", "WinAppDriver", "Playwright", "SpecFlow", "Azure DevOps", "Jira", "CI/CD Pipelines"],
      },
      {
        title: "SDET I",
        start: "2021-07",
        end: "2022-08",
        range: "Jul 2021 to Aug 2022",
        summary: "Automated validation testing for enterprise applications in regulated environments.",
        achievements: [
          "Automated validation for Veeva, Sage, and Rhythm with Selenium, Appium, and Postman.",
          "Built Power BI reports so test runs were visible as they happened.",
        ],
        technologies: ["Selenium", "Appium", "Postman", "SpecFlow", "Power BI", "C#/.NET"],
      },
    ],
  },
];

export const educationContent = [
  {
    key: "wpi",
    school: "Worcester Polytechnic Institute",
    place: "Worcester, MA",
    degree: "M.S. in Data Science",
    start: "2025-08",
    end: "2027-05",
    range: "Aug 2025 to May 2027 (expected)",
    score: "GPA 4.00 / 4.00",
    notes: ["Graduate research assistant at the Wildfire Interdisciplinary Research Center since March 2026."],
    fromClass: [
      { section: "research", slug: "spgd", text: "SPGD, an optimizer study run on WPI's Turing cluster" },
      { section: "projects", slug: "driver-verif", text: "Driver verification, first on the class leaderboard" },
    ],
  },
  {
    key: "nmims",
    school: "NMIMS University",
    place: "Mumbai, India",
    degree: "B.S. in Applied Statistics and Analytics",
    start: "2017-07",
    end: "2021-05",
    range: "Jul 2017 to May 2021",
    score: "CGPA 2.95 / 4.00",
    notes: [
      "Statistics, data analysis, programming, and applied math, mostly in R and Python, with some C.",
    ],
    courses: ["Data Science", "Time Series Analysis", "Financial Risk Modeling", "Multivariate Statistics"],
  },
];

export const researchContent = [
  {
    slug: "spgd",
    shortName: "SPGD optimizer",
    title: "SPGD on Non-Convex ML Loss Landscapes",
    category: "Optimization study",
    summary: "An empirical study of Steepest Perturbed Gradient Descent on real ML loss landscapes. I wrote it as a PyTorch optimizer subclass and benchmarked it against SGD, Adam, PGD, and a random-perturbation control across synthetic, tabular, vision, and matrix-completion workloads.",
    metrics: [
      { value: "+3.78pp", label: "Paired CIFAR lift" },
      { value: "5", label: "Optimizers" },
      { value: "4", label: "Task domains" },
    ],
    achievements: [
      "Wrote SPGD, PGD, and a random-perturbation control as PyTorch Optimizer subclasses, all run under a paired-seed protocol.",
      "The gain comes from the steepest-selection rule, not from the perturbation noise.",
      "+3.78pp paired test-accuracy gain over the random control on CIFAR-10 with ResNet-18.",
    ],
    technologies: ["PyTorch", "Python", "AI/ML", "CUDA"],
    links: [
      {
        label: "Report",
        href: "https://github.com/shyampatadia/spgd_research/blob/master/report/report.pdf",
      },
      { label: "Repo", href: "https://github.com/shyampatadia/spgd_research" },
    ],
  },
  {
    slug: "param-golf",
    shortName: "Parameter Golf",
    title: "Parameter-Golf LLM Ablation Study",
    category: "Language-model ablations",
    summary: "46 controlled ablations of decoder-only Transformer LMs trained from scratch under a 16 MB post-quantization artifact budget, sweeping precision, RoPE variants, optimizers, and parameter-efficient weight schemes.",
    metrics: [{ value: "1.2147", label: "bpb @ 15.87 MB" }],
    achievements: [
      "INT8 post-training quantization held up better than INT6 QAT and INT4.",
      "Muon with partial RoPE was the most reliable configuration inside the budget, across seeds.",
    ],
    technologies: ["PyTorch", "Python", "AI/ML"],
    links: [
      { label: "Report", href: "https://github.com/shyampatadia/parameter-golf/blob/main/report/report.pdf" },
      { label: "Repo", href: "https://github.com/shyampatadia/parameter-golf" },
    ],
  },
  {
    slug: "github-estimator",
    shortName: "GitHub account estimate",
    title: "GitHub Account Population Estimator",
    category: "Survey sampling",
    summary: "Stratified random-sampling estimator for GitHub's full 261.7M-ID account space, using async API collection across 7 strata and bootstrap percentile confidence intervals. Published with code and a live dashboard.",
    metrics: [{ value: "214.1M", label: "Estimated accounts" }],
    achievements: [
      "Sampled 16K IDs across 7 strata and checked them against 8K IDs queried exhaustively.",
      "Estimated 214.1M valid accounts (95% CI 212.5M to 215.7M) from 0.009% of the ID space.",
    ],
    technologies: ["Python", "JavaScript", "GitHub", "Next.js"],
    links: [
      { label: "Live report", href: "https://github-user-estimation-webapp.vercel.app/report" },
      { label: "Repo", href: "https://github.com/shyampatadia/github-user-estimation-webapp" },
    ],
  },
];

export const projectsContent = [
  {
    slug: "manava",
    shortName: "Manava",
    title: "Manava: AI for pharma validation",
    category: "AI platform at xLM",
    summary: "An AI platform that does the manual documentation and testing work in pharma software validation. I was tech lead and architect from the first version to v2.0.0. It runs on-prem at four client manufacturing sites and inside xLM for its own 21 CFR Part 11 validation.",
    metrics: [
      { value: "4", label: "client manufacturing sites" },
      { value: "v2.0.0", label: "from the first version" },
    ],
    achievements: [
      "LangGraph and CrewAI agents write and update URS documents, define test strategies, and draft IQ/OQ/PQ reports.",
      "A computer-use agent executes the tests on Azure Container Apps and Selenium Grid infrastructure I designed.",
      "I built across the stack: the customer-facing UI, FastAPI services, PostgreSQL and MongoDB, and GPU inference with vLLM.",
    ],
    technologies: [
      "LLMs & VLMs",
      "LangGraph",
      "CrewAI",
      "FastAPI",
      "PostgreSQL",
      "MongoDB",
      "PyTorch",
      "vLLM",
      "Azure",
      "Selenium",
      "Docker",
      "Kubernetes",
      "CI/CD Pipelines",
      "AWS",
    ],
    links: [
      {
        label: "Read the writeup",
        href: "https://www.continuousintelligence.ai/blog/transform-validation-with-continuous-intelligent-validation",
      },
    ],
  },
  {
    slug: "driver-verif",
    shortName: "Driver verification",
    title: "Few-Shot Driver Verification from GPS Trajectories",
    category: "Deep learning, course project",
    summary: "Siamese ConvTransformer for few-shot driver verification from 100-step GPS sub-trajectories. Trained on 150K pairs to learn a transferable similarity function for 100 unseen drivers. Ranked first on the course leaderboard.",
    metrics: [{ value: "0.8861", label: "Unseen-driver test acc" }],
    achievements: [
      "Combined a dilated 1D conv stem with a 4-layer pre-norm Transformer and L2-normalized 128-d embeddings.",
      "Trained on 2× A30 GPUs with BCE + cosine-margin loss, FP16, and DDP. Ranked first on the course leaderboard.",
    ],
    technologies: ["PyTorch", "Python", "CUDA", "AI/ML", "SLURM"],
    links: [
      {
        label: "Report",
        href: "https://github.com/shyampatadia/meta-learning-driver-classification/blob/master/submissions/baseline_1/report.pdf",
      },
      { label: "Repo", href: "https://github.com/shyampatadia/meta-learning-driver-classification" },
    ],
  },
  {
    slug: "olist",
    shortName: "Customer segmentation",
    title: "Olist E-Commerce Customer Segmentation",
    category: "Customer segmentation",
    summary: "Unsupervised segmentation of 74,680 Olist customers. I built 18 RFM and behavioural features and narrowed them to 7 with low correlation, which gave 6 segments at silhouette 0.607 and a 0.04% generalization gap.",
    metrics: [{ value: "0.607", label: "Silhouette" }],
    achievements: [
      "Built 18 RFM and behavioural features, then kept the 7 whose pairwise correlation stayed under 0.493.",
      "85% of customers only ever bought once. A small group bought repeatedly and spent far more.",
    ],
    technologies: ["Python", "Scikit-learn", "Pandas"],
  },
  {
    slug: "cats",
    shortName: "Anomaly detection",
    title: "CATS Anomaly Detection",
    category: "Anomaly detection",
    summary: "Industrial sensor anomaly-detection pipeline combining statistical features, XGBoost, LSTMs, and autoencoders behind a Flask inference API for multivariate time-series monitoring.",
    achievements: [
      "Tested XGBoost, LSTMs, and autoencoders, then ensembled across the strongest signals.",
      "Exposed real-time detection through a Flask API for streaming sensor data.",
    ],
    technologies: ["Python", "Flask", "AI/ML"],
  },
  {
    slug: "sentiment",
    shortName: "Sentiment trading",
    title: "Sentiment-Based Trading System",
    category: "Trading signals",
    summary: "AI-assisted intraday trading signal system combining BERT-based news sentiment with technical indicators. Automated news scraping, sentiment classification, and backtesting.",
    metrics: [{ value: "2.6%", label: "Avg daily return" }],
    achievements: [
      "Scraped financial news with Selenium and classified sentiment with a fine-tuned BERT.",
      "Combined sentiment with technical indicators in a backtested intraday strategy at 1:2.5 risk-reward.",
    ],
    technologies: ["Python", "BERT", "Selenium", "FastAPI"],
  },
];

// The home page shows one current thing from each side.
export const featuredWork = [
  { section: "projects", slug: "manava" },
  { section: "projects", slug: "driver-verif" },
  { section: "research", slug: "param-golf" },
];

export const credentialsContent = {
  intro: "Certifications in cloud fundamentals, Scrum, and software development process.",
  certifications: [
    {
      title: "Microsoft Azure Fundamentals (AZ-900)",
      issuer: "Microsoft",
      domain: "microsoft.com",
      issued: "Jan 2024",
      validity: "No expiration",
      summary: "Azure's core services and cloud concepts. At xLM I used Azure DevOps, Container Apps, and Artifacts for most of the release work.",
      verifyHref: "https://learn.microsoft.com/api/credentials/share/en-us/shyampatadia-8140/29B59629A9ED3204?sharingId=E0BA6AFC4738A529",
    },
    {
      title: "Certified Scrum Developer",
      issuer: "Scrum Alliance",
      domain: "scrumalliance.org",
      issued: "Aug 2022",
      validity: "Valid for 2 years",
      summary: "Scrum from the developer's side, including test-driven development and continuous integration.",
      verifyHref: "https://www.linkedin.com/in/shyampatadia/details/certifications/1727168532659/single-media-viewer/?type=DOCUMENT&profileId=ACoAABwgP5MBGig335e2bdKco_sWHOZKwbBuM9g",
    },
    {
      title: "Software Development Processes",
      issuer: "Coursera",
      domain: "coursera.org",
      issued: "2021",
      validity: "No expiration",
      summary: "Software development lifecycles and process models.",
      verifyHref: "https://coursera.org/verify/LYMPLSJXAM5P",
    },
  ],
};

// The Skills page: every skill, grouped into the six areas (islands) of the skills globe. The
// areas follow the resume's own skill groups.
export const skillColumns = [
  [
    { title: "Languages", skills: ["Python", "C# / .NET", "SQL", "JavaScript", "Bash / PowerShell", "Java", "C++", "Julia", "CUDA"] },
    { title: "Testing", skills: ["Selenium", "Playwright", "Appium", "WinAppDriver", "SpecFlow", "Postman", "PyTest", "Cucumber"] },
  ],
  [
    { title: "AI tools and agents", skills: ["LLMs & VLMs", "LangGraph", "CrewAI", "RAG Architecture", "LangChain", "DSPy", "Mem0", "Claude Code", "Codex", "Hermes Agent", "n8n"] },
    { title: "Cloud and infrastructure", skills: ["Azure", "AWS", "Docker", "Kubernetes", "CI/CD Pipelines", "Terraform", "vLLM", "SLURM"] },
  ],
  [
    { title: "Web, APIs, and data", skills: ["FastAPI", "Flask", "Next.js", ".NET Core", "Django", "PostgreSQL", "MongoDB", "Redis", "SQL Server", "MySQL", "DynamoDB", "Vector Databases", "Power BI", "Tableau"] },
    { title: "Machine learning", skills: ["PyTorch", "Scikit-learn", "Pandas", "PySpark", "BERT / NLP"] },
  ],
];
