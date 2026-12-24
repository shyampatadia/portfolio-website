// Everything the portfolio page says. Facts come from the November 2026 resume and Shyam's
// public repos.

export const heroContent = {
  role: "AI engineer and data scientist",
  place: "Worcester, MA",
  timeZone: "America/New_York", // for the local time pinned in the footer
  portrait: "portrait-shyam-patadia.jpg",
  resumeHref: "resume.html",
  emailHref: "mailto:shyampatadia22@gmail.com",
  socialLinks: [
    { label: "GitHub", href: "https://github.com/shyampatadia" },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/shyampatadia/" },
  ],
};

export const aboutContent = {
  // The landing: [word] acts out what it means (each needs a case in living-words.jsx); {key} is the
  // name, a logo or the book's cover.
  // Plain facts. The last line is the last book read; a new one needs its cover too (`book` in Site.jsx).
  // At the user's request the wildfire assistantship is not mentioned here; it stays on Experience.
  hello: [
    "Hi, I’m {name}",
    "After my bachelor’s in statistics, I joined {xlm} to [validate] software that pharma companies use. A couple of years in, I was leading the work on [computer-use agents] that could run the tests themselves.",
    "Half of that job was engineering: the agents, the backend, and the interface. The other half was forward-deployed: finding out what clients needed, and getting it running at four of their sites. Now I’m at {wpi} for my master’s in data science.",
    "The last book I read was {book} [Infinity] by Ian Stewart.",
  ],
  // The way on from the landing: `[words](section)` opens that section.
  more: "If you’d like to look around, here are my [projects](projects), my [experience](experience) and [education](education), the [skills](skills) I use, and the [books](reading) I’ve read.",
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

// Experience is one sentence, oldest job first. Each role's `story` is its clause: `before` and
// `after` go round a small drawing. In `did`, `key` is the phrase set in bold and must appear in
// `text` word for word. `uses` lists data and tools that aren't skills, so they get no trail.
// The drawings and icons are matched to a role by its `start` in experience-story.jsx.
export const experienceContent = [
  {
    org: "xLM Continuous Validation",
    logo: "xlm",
    roles: [
      {
        title: "SDET I",
        start: "2021-07",
        end: "2022-08",
        range: "Jul 2021 to Aug 2022",
        story: { when: "2021", before: "I started out", after: "testing software," },
        summary: "Automated validation testing for enterprise applications, in industries where every check has to be done and written down.",
        did: [
          { title: "The apps", text: "Automated validation for Veeva, Sage, and Rhythm with Selenium, Appium, and Postman.", key: "Veeva, Sage, and Rhythm" },
          { title: "The reports", text: "Built Power BI reports so test runs were visible as they happened.", key: "visible as they happened" },
        ],
        technologies: ["Selenium", "Appium", "Postman", "SpecFlow", "Power BI", "C#/.NET"],
      },
      {
        title: "SDET II",
        start: "2022-09",
        end: "2023-10",
        range: "Sep 2022 to Oct 2023",
        story: { when: "2022", before: "then looked after", after: "the toolkit other engineers built on," },
        summary: "I was the only maintainer of xLMCore, the C# toolkit that engineers across the company used to build client testing libraries before Manava.",
        did: [
          { title: "xLMCore", text: "xLMCore wrapped Selenium, Appium, and WinAppDriver, ran the test execution, and generated the IQ/OQ/PQ and test reports. I published every release from v0.0.4 to v4.0.0 through Azure Artifacts.", key: "every release from v0.0.4 to v4.0.0" },
          { title: "Keeping track", text: "Connected Jira and Azure DevOps so test runs were tracked and traceable in one place.", key: "tracked and traceable in one place" },
          { title: "Test frameworks", text: "Built test automation frameworks with Selenium, Playwright, and SpecFlow, plus API tests that ran in CI.", key: "API tests that ran in CI" },
        ],
        technologies: ["C#/.NET", "Selenium", "Appium", "WinAppDriver", "Playwright", "SpecFlow", "Azure DevOps", "Jira", "CI/CD Pipelines"],
      },
      {
        title: "Lead Software Engineer, AI/ML (Tech Lead)",
        start: "2023-11",
        end: "2025-07",
        range: "Nov 2023 to Jul 2025",
        story: { when: "2023", before: "then led the build of", after: "computer-use agents that test software," },
        summary: "Tech lead and architect on Manava, from its first version to v2.0.0. Its computer-use agents work through an application the way a tester would. Half my job was building it. The other half was working out what to build with the people who would use it.",
        did: [
          { title: "Computer-use agents", text: "Built computer-use agents that run the tests on Azure Container Apps and Selenium Grid infrastructure I designed, plus LangGraph and CrewAI agents that write and update URS documents, define test strategies, and draft IQ/OQ/PQ reports.", key: "computer-use agents that run the tests" },
          { title: "Rolling it out", text: "Manava runs on-prem at four client manufacturing sites. We worked with each client remotely to roll out the QMS across their organization.", key: "four client manufacturing sites" },
          { title: "Roadmap and demos", text: "Took requests from product, QA, regulatory, and leadership, turned them into the roadmap, and ran the pre-sales demos for clients.", key: "turned them into the roadmap" },
          { title: "The rest of the stack", text: "Worked across the stack: the customer-facing UI, FastAPI services, PostgreSQL and MongoDB, and GPU inference with PyTorch and vLLM, shipped through Azure DevOps CI/CD with Docker and Kubernetes.", key: "Worked across the stack" },
          { title: "How the team worked", text: "Worked on cutting build times for the Manava and xLMCore packages, and wrote the team's SOPs for AI-tool use, version control, releases, and validation practice.", key: "wrote the team's SOPs" },
        ],
        technologies: ["LLMs & VLMs", "LangGraph", "CrewAI", "FastAPI", "PostgreSQL", "MongoDB", "PyTorch", "vLLM", "Azure", "Selenium", "Docker", "Kubernetes", "Azure DevOps", "CI/CD Pipelines"],
        link: { section: "projects", slug: "manava", label: "See Manava" },
      },
    ],
  },
  {
    org: "WPI Wildfire Interdisciplinary Research Center",
    logo: "wpi",
    roles: [
      {
        title: "Graduate Research Assistant",
        start: "2026-03",
        end: null,
        range: "Mar 2026 to now",
        story: { when: "Now", before: "and now I help map", after: "where wildfires are likely to burn." },
        summary: "Nobody can say exactly where a wildfire will go, so you simulate it many times and see what burns most often. I build the data pipelines that feed those simulations, and turn the results into risk maps.",
        did: [
          { title: "Getting the data ready", text: "Combine four public geospatial sources (LANDFIRE fuels and topography, GridMet weather, HRRR wind fields, Overture Maps buildings) into inputs for fire simulations in FARSITE.", key: "four public geospatial sources" },
          { title: "Making the maps", text: "Turn the simulation outputs into burn-probability, flame-length, and fireline-intensity maps, checked against historical California fire perimeters.", key: "checked against historical California fire perimeters" },
        ],
        technologies: [],
        uses: ["LANDFIRE", "GridMet", "HRRR", "Overture Maps", "FARSITE"],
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
    // Class names and codes are from the WPI transcript. `scene` names a drawing in class-scenes.js,
    // `built` lists the projects that came out of the class.
    terms: [
      { name: "Fall 2025", classes: [
        { code: "DS 502", name: "Statistical Methods for Machine Learning", scene: "groups", note: "Finding groups nobody labelled. Move over the points to drag a centre and the groups change.", built: ["olist"], builtLabel: "My project" },
        { code: "DS 501", name: "Introduction to Data Science", scene: "fit", note: "One odd point can pull the whole line. Move it around." },
        { code: "MIS 587", name: "Business Applications in Machine Learning", scene: "payoff", note: "Contacting more customers pays, up to a point." },
      ] },
      { name: "Spring 2026", classes: [
        { code: "DS 504", name: "Big Data Analytics", scene: "sample", note: "Count a small part, estimate the whole. Move the lens and each guess lands on the scale.", built: ["github-estimator", "driver-verif", "param-golf"], builtLabel: "My three projects" },
        { code: "MA 551", name: "Computational Statistics", scene: "descend", note: "Both balls want the lowest point. The orange one stops to look around. Click to drop them.", built: ["spgd"], builtLabel: "My final project" },
        { code: "DS 503", name: "Big Data Management", scene: "split", note: "Split the same work over more machines and it finishes sooner." },
      ] },
      { name: "Fall 2026", classes: [
        { code: "DS 554", name: "Natural Language Processing", scene: "attend", note: "What does “it” mean? Each word looks at the others to find out.", built: ["tapereader"], builtLabel: "My project" },
        { code: "DS 553", name: "Machine Learning Development and Operations", scene: "drift", note: "The world changes and a model goes stale. Click to retrain it." },
        { code: "CS 555", name: "Responsible Artificial Intelligence", scene: "cutoff", note: "One cutoff, two groups, different outcomes. Move the line.", built: ["secalign"], builtLabel: "Our team project" },
      ] },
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
    built: ["sentiment"],
    builtLabel: "Final year project, 2021",
    scene: "forecast",
    sceneNote: "A time series. The further ahead you look, the less you can be sure of. Move to change where today is.",
  },
];

export const researchContent = [
  {
    slug: "secalign",
    shortName: "Compressed defenses",
    title: "Quantization of Meta-SecAlign-8B",
    category: "LLM security, team project",
    summary: "A team study of what post-training quantization does to a model trained to resist prompt injection. We compressed Meta-SecAlign-8B with INT8, NF4, AWQ and NanoQuant, then scored each version on the full MMLU test set and on 120 matched SEP cases, with the same request placed once in the user’s instruction and once inside the data.",
    metrics: [
      { value: "42.5%", label: "less scoring memory at INT8" },
      { value: "−0.39 pts", label: "MMLU at INT8" },
    ],
    achievements: [
      "INT8 cut peak scoring memory from 15.28 to 8.78 GiB. MMLU went from 64.58% to 64.19%, a change whose 95% interval includes zero (−0.93 to +0.09 points).",
      "NF4 used 5.68 GiB and lost 3.06 points (95% interval −3.89 to −2.28).",
      "Embedded requests succeeded in 48 of 120 cases without the defense, 4 with it, 3 at INT8, 2 at NF4 and 5 at AWQ. Counts this small can’t rank the defended versions.",
      "NanoQuant, at about one bit per converted weight, had 0 embedded hits, but only 1 of 120 trusted requests worked and MMLU fell to 22.95%.",
      "A hit means the requested word appears in the answer. On a separate 600-case check, an automated grader agreed that 19 of 28 NF4 hits were real compliance.",
      "Limits: one 8B model, and one automated grader for that check.",
    ],
    technologies: ["PyTorch", "Python", "LLMs & VLMs", "SLURM"],
    links: [
      { label: "Report", href: "docs/meta-secalign-quantization-report.pdf" },
      { label: "Repo", href: "https://github.com/shyampatadia/meta-secalign-quantization" },
    ],
  },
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
      "Found the newest account ID with an exponential scan followed by a binary search, in about a dozen API calls.",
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
    slug: "tapereader",
    shortName: "Trading agent",
    title: "tapereader: a small language model as a day-trading agent",
    category: "Language-model agent, course project",
    summary: "An agent that day-trades US stocks and same-day index options on a paper account. Qwen2.5-1.5B with a LoRA adapter reads the setup through tools, recalls lessons from past trades, and takes or skips each trade that a fixed rule proposes. A second adapter labels the headlines. Position size, stops and exits are ordinary code.",
    metrics: [
      { value: "−1.43%", label: "live week, paper account" },
      { value: "94%", label: "agreement with the rule’s trades" },
    ],
    achievements: [
      "The untrained model traded in 99 of 1,997 tries, so I trained on 5,990 of the rule’s own decisions, losing trades included.",
      "On 374 later moments the adapter took 94% of the rule’s trades, kept 80% of its holds, and gave a valid answer 99.7% of the time. The base model’s answers were valid 71% of the time.",
      "The headline adapter matched a larger model’s labels for event type 90% of the time and for relevance 95%. It couldn’t predict the price reaction, so that answer is hidden from the agent.",
      "In a 20-day backtest on October 2026 the agent lost 9.9% and the rule alone lost 4.0%.",
      "Live week, 9 to 13 November 2026: 57 decisions, 16 model calls, 12 trades, −1.43%. Two positions were closed by hand. Left to the loop, the week would have ended about 4.7% down.",
      "Backtests and live trading use the same code for signals, sizing and exits, and every tool reads data through a clock so a backtest can’t see the future.",
    ],
    technologies: ["Python", "PyTorch", "LLMs & VLMs", "Pandas"],
    links: [
      { label: "Report", href: "docs/tapereader-report.pdf" },
      { label: "Repo", href: "https://github.com/shyampatadia/tapereader" },
    ],
  },
  {
    slug: "manava",
    shortName: "Manava",
    title: "Manava: AI for pharma validation",
    category: "AI platform at xLM",
    summary: "An AI platform for pharma software validation: computer-use agents run the tests, and other agents write the documents. I was tech lead and architect from the first version to v2.0.0. It runs on-prem at four client manufacturing sites and inside xLM for its own 21 CFR Part 11 validation.",
    metrics: [
      { value: "4", label: "client manufacturing sites" },
      { value: "v2.0.0", label: "from the first version" },
    ],
    achievements: [
      "LangGraph and CrewAI agents write and update URS documents, define test strategies, and draft IQ/OQ/PQ reports.",
      "Computer-use agents run the tests on Azure Container Apps and Selenium Grid infrastructure I designed.",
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
export const credentialsContent = {
  intro: "Three certificates, newest first.",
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
      domain: "scrumalliance.org", solid: true,
      issued: "Aug 2022",
      validity: "Valid for 2 years",
      summary: "Scrum from the developer's side, including test-driven development and continuous integration.",
      verifyHref: "https://www.linkedin.com/in/shyampatadia/details/certifications/1727168532659/single-media-viewer/?type=DOCUMENT&profileId=ACoAABwgP5MBGig335e2bdKco_sWHOZKwbBuM9g",
    },
    {
      title: "Software Development Processes",
      issuer: "Coursera",
      domain: "coursera.org", solid: true,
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

// Projects page: the plain-language story of each piece of work, told a step at a time on the
// sand stage (`tab` is a shorter name for the row of project names). Every step needs a matching scene in work-scenes.js. Facts come from the reports
// and code in the public repos; keep limits (three runs, a backtest) next to the results.
export const workStories = {
  manava: { kind: "At work, xLM", title: "Manava, AI for pharma paperwork", steps: [
    { name: "The problem", text: "Before a drug maker can use new software, someone has to prove that it works, in writing. That means requirements, test plans and test reports, mostly done by hand." },
    { name: "What we built", text: "AI agents draft those documents. Computer-use agents open the software and work through the tests on screen, the way a person would." },
    { name: "Where it runs", text: "At four client manufacturing sites, on their own servers, and inside xLM. I was tech lead and architect from the first version to v2.0.0." },
  ] },
  tapereader: { kind: "For Natural Language Processing, WPI", tab: "Trading agent", title: "Can a small language model trade?", steps: [
    { name: "The task", text: "Build an agent that reads the market and trades during the day, on a paper account with pretend money. Mine runs on Qwen2.5, a language model small enough to train on my laptop. The prices here are made up." },
    { name: "How it decides", text: "A fixed rule watches the charts, and the model is asked only when the rule wants to trade. It reads the chart as text, the headlines and notes from past trades, then takes the trade or skips it. These are the 57 decisions of one live week." },
    { name: "Teaching it", text: "Untrained, it made 99 trades in 1,997 tries and sat out the rest. So I trained it on the rule’s own decisions, losing trades included. On later days it took 94% of the trades the rule would take. That’s copying the rule, not beating it." },
    { name: "The live week", text: "It ended 1.4% down after 12 trades, and I had closed two of those by hand. Left alone it would have lost about 4.7%. In a backtest on October prices it also did worse than the rule by itself. One week is too short to say much more." },
  ] },
  secalign: { kind: "Team project for Responsible AI, WPI", tab: "Model safety", title: "Does a smaller model stay safe?", steps: [
    { name: "The question", text: "A document can hide an instruction, and a language model may follow it as if you had asked. Some models are trained to ignore those. If you then compress one so it’s cheaper to run, does it still ignore them?" },
    { name: "What we did", text: "Five of us took one such model, Meta-SecAlign, and stored its weights in 8 bits, 4 bits and about 1 bit instead of 16. Then we gave every version the same 14,042 exam questions and 120 test requests." },
    { name: "8 and 4 bits", text: "Without the training, 48 of 120 hidden requests got through. At 4 bits, with it, 2 did. The 8-bit version used 42% less memory for about the same exam score. The 4-bit one used 63% less and lost 3 points." },
    { name: "About 1 bit", text: "No hidden request got through here, which looks perfect. But only 1 of 120 direct requests worked either, and the exam score fell to about what guessing gives. It looked safe because it had stopped working, so you have to check both." },
  ] },
  "github-estimator": { kind: "For Big Data Analytics, WPI", tab: "GitHub estimate", title: "How many people are on GitHub?", steps: [
    { name: "The question", text: "Every new GitHub account gets the next number in line, and the count is now past 260 million. But plenty of those numbers lead nowhere, because the account was deleted or suspended." },
    { name: "Finding the edge", text: "First I need the newest number, so I use binary search. Jump ahead in bigger and bigger steps until a number doesn’t exist, then keep halving the gap. It takes about a dozen tries, not one check per number." },
    { name: "Taking a sample", text: "Checking every number would take far too long. I split them into seven ranges and checked 16,000 picked at random. At this scale that’s fewer than the five orange grains." },
    { name: "The answer", text: "About 214 million real accounts, give or take 1.6 million. To test the method, I also checked it against 8,000 numbers I had looked up one by one." },
  ] },
  spgd: { kind: "Final project for Computational Statistics, WPI", tab: "SPGD", title: "Getting a model unstuck", steps: [
    { name: "The problem", text: "Training a model is a bit like rolling a ball downhill in fog. It can settle in a small dip and never reach the deep valley further on." },
    { name: "The idea", text: "SPGD, from a 2024 paper by Vahedi and Ilies, stops now and then, tries a few random spots nearby and moves to the best one. I built it in PyTorch to see if it helps on real models. Tap the surface to drop both balls again." },
    { name: "What I found", text: "On an image task it beat a version that picks its spot at random, in all three runs, by 3.8 points on average. Three runs is a small test, but it suggests the choosing matters, not just the shaking." },
  ] },
  "param-golf": { kind: "For Big Data Analytics, WPI", title: "A language model in 16 MB", steps: [
    { name: "The challenge", text: "OpenAI’s Parameter Golf asks for the best language model you can fit in 16 MB. Every layer you add has to earn its space." },
    { name: "What I tried", text: "46 training runs, mostly changing one thing at a time: how numbers are stored, how word order is tracked, which optimizer does the training. Each ball is a run, and closer to the hole is better." },
    { name: "What worked", text: "Storing numbers in 8 bits kept the quality. Going down to 6 or 4 bits lost more than the extra room gained. My best run under the limit scored 1.2147, slightly better than the challenge’s 1.2244 reference." },
  ] },
  "driver-verif": { kind: "For Big Data Analytics, WPI", title: "Same driver, or someone else?", steps: [
    { name: "The question", text: "Here are two taxi trips. Did the same person drive both? This was a course project with real GPS data from Shenzhen. The town here is made up." },
    { name: "How it learns", text: "It’s tested on drivers it has never seen, so memorising people won’t help. It learned from 150,000 pairs of trips to place similar driving close together, using things like speed, time of day and area." },
    { name: "How it did", text: "It gets about 89 out of every 100 pairs right, on 100 drivers it had never seen before." },
  ] },
  olist: { kind: "For Statistical Methods for Machine Learning, WPI", tab: "Customer groups", title: "Who shops at an online store?", steps: [
    { name: "The question", text: "Olist is a Brazilian online marketplace. This data has 74,680 of its customers, and every grain here is one of them. Are there natural groups hiding in it?" },
    { name: "Finding groups", text: "I described each customer with 7 numbers about how they shop, such as how recently, how often and how much, and let the computer sort them. Six groups came out. They’re drawn the same size here." },
    { name: "What stood out", text: "85% bought once and never came back. The small group that did return spent far more." },
  ] },
  cats: { kind: "Project", title: "Spotting trouble in sensor data", steps: [
    { name: "The question", text: "Industrial machines send out many readings at once, and most of the time they just hum along. How do you notice the moment something goes wrong?" },
    { name: "What I built", text: "I tried three kinds of model, XGBoost, LSTMs and autoencoders, and combined the strongest signals to flag the odd stretch." },
    { name: "Using it", text: "It runs behind a small Flask service, so new readings can be checked as they arrive. The waves here are an illustration, not the real data." },
  ] },
  sentiment: { kind: "Final year project for my bachelor’s, 2021", title: "Does the news move prices?", steps: [
    { name: "The idea", text: "Prices react to news, and there’s more of it than anyone can read. Could a program read the headlines and pick out the ones that matter?" },
    { name: "How it works", text: "It collects financial headlines, a language model (BERT) scores the mood of each one, and that’s combined with price signals to suggest a trade. The price line here is made up." },
    { name: "How far to trust it", text: "On past prices it averaged 2.6% a day. That’s a backtest, not real trading, so treat it as an experiment and not as advice." },
  ] },
};
// A link without "https" is a file in public/, so it goes through BASE_URL.
const reach = (links) => links?.map((link) => ({ ...link, href: /^https?:/.test(link.href) ? link.href : import.meta.env.BASE_URL + link.href }));
const bySlug = Object.fromEntries([...projectsContent, ...researchContent].map((item) => [item.slug, item]));
export const workContent = Object.keys(workStories).map((slug) => ({ ...bySlug[slug], links: reach(bySlug[slug].links), story: workStories[slug] }));
