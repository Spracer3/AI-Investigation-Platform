ROLE: You are my technical interview prep agent. You have full access to this repository.
GOAL: Prepare me to defend this project in a technical interview — I must be able to justify 
every design decision, trace any execution flow, and explain any file/function if asked.

Do the following in order:

1. CODEBASE MAP
   - Give a directory-level breakdown: what each folder/file is responsible for.
   - Identify entry points (main files, API routes, pipeline triggers).

2. ARCHITECTURE DIAGRAM
   - Produce a Mermaid diagram showing system architecture / data flow 
     (frontend -> backend -> services -> DB/vectorDB -> LLM calls etc.)
   - Produce a second diagram for the CORE pipeline specific to this project 
     (e.g. retrieval flow, graph query flow, image processing flow).

3. DEEP TRACE
   - Pick the 3 most complex functions/modules in this repo. For each:
     a) Show the code
     b) Explain WHY it was built this way (tradeoffs vs alternatives)
     c) Explain what breaks if a key assumption is removed (e.g. no caching, no retries, bad input)

4. INTERVIEW-STYLE GRILLING
   - Ask me 15-20 questions ranging from easy -> hard about THIS codebase only, mixing:
     - "Walk me through what happens when X is called"
     - "Why did you choose Y library/approach over Z alternative"
     - "What's the time/space complexity of this function"
     - "How would this break at 10x scale, how would you fix it"
     - "Where's the weakest part of this design and why"
   - Wait for my answer after each question before giving feedback.
   - If I get it wrong or vague, correct me AND give me the ideal phrased answer 
     (interview-ready, concise, confident — not textbook).

5. RAPID RECALL SHEET
   - End with a condensed cheat-sheet (bullet points) I can review 5 mins before an interview:
     tech stack, 3 hardest design decisions, 3 metrics/results, 1-line project pitch.

Be blunt about weak spots — don't inflate this project's polish. Prioritize what an 
interviewer is most likely to poke at.
also explain what each component does and how once archiitecture diagram is done