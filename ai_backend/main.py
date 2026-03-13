from fastapi import FastAPI, WebSocket, UploadFile, Form
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
from groq import Groq
from dotenv import load_dotenv
from datetime import timedelta
import chromadb
import fitz  # PyMuPDF
import uuid
import base64
from sentence_transformers import SentenceTransformer
from langchain_text_splitters import RecursiveCharacterTextSplitter

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

embedding_model = SentenceTransformer("all-MiniLM-L6-v2")

CHROMA_DB_PATH = "./chroma_db"
COLLECTION_NAME = "case"
CHUNK_SIZE = 1500
CHUNK_OVERLAP = 250
MIN_CHARS_PER_PAGE = 50

connections = []

# Initialize Groq client
client = Groq()

# Store meeting transcripts
transcripts = []

def get_recent_transcripts():

    now = datetime.now()
    two_minutes_ago = now - timedelta(minutes=2)

    recent = []

    for t in transcripts:
        try:
            t_time = datetime.strptime(t["time"], "%H:%M:%S")
            t_time = now.replace(hour=t_time.hour, minute=t_time.minute, second=t_time.second)

            if t_time >= two_minutes_ago:
                recent.append(t)
        except:
            continue

    return recent


# ---------------------------
# WebRTC Signaling Server
# ---------------------------
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    connections.append(websocket)

    try:
        while True:
            data = await websocket.receive_text()

            for conn in connections:
                if conn != websocket:
                    await conn.send_text(data)

    except:
        connections.remove(websocket)


# ---------------------------
# Transcription Endpoint
# ---------------------------
@app.post("/transcribe")
async def transcribe(file: UploadFile, speaker: str = Form(...)):

    audio_bytes = await file.read()
    
    # Ignore empty or very small files that cannot be valid webm audio
    if len(audio_bytes) < 100:
        return {"error": "file too small"}

    try:
        result = client.audio.transcriptions.create(
            file=("audio.webm", audio_bytes),
            model="whisper-large-v3"
        )
        text = result.text.strip()
    except Exception as e:
        print(f"Transcription error: {e}")
        return {"error": str(e)}

    if not text:
        return {"status": "no text"}

    timestamp = datetime.now().strftime("%H:%M:%S")

    entry = {
        "time": timestamp,
        "speaker": speaker,
        "text": text
    }

    transcripts.append(entry)

    print(f"[{timestamp}] {speaker}: {text}")

    return entry

def retrieve_relevant_chunks(query, case_id, top_k=4):

    chroma_client = chromadb.PersistentClient(path=CHROMA_DB_PATH)
    collection = chroma_client.get_or_create_collection(name=case_id)

    query_embedding = embedding_model.encode(query).tolist()

    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k
    )

    docs = results.get("documents", [[]])[0]

    return docs

def llm_call(prompt):
    response = client.chat.completions.create(
        model="openai/gpt-oss-120b",
        messages=[
            {"role": "system", "content": "You assist investigators using available evidence."},
            {"role": "user", "content": prompt}
        ],
        temperature=0.2
    )

    return response.choices[0].message.content

def is_chunk_important(chunk_text):

    prompt = f"""
You are analyzing evidence for an investigation.

Determine if the following text contains IMPORTANT investigative information.

Important information includes:
- people involved
- organizations
- locations
- events
- attacks
- transactions
- timeline events
- suspicious activity

Respond ONLY with:
YES or NO

TEXT:
{chunk_text}
"""

    response = llm_call(prompt)

    return "YES" in response.upper()

@app.post("/ask-ai")
async def ask_ai(file: UploadFile, case_id: str = Form(...)):

    audio_bytes = await file.read()

    if len(audio_bytes) < 100:
        return {"error": "question audio too small"}

    try:
        result = client.audio.transcriptions.create(
            file=("question.webm", audio_bytes),
            model="whisper-large-v3"
        )

        question = result.text.strip()

    except Exception as e:
        print("Question transcription error:", e)
        return {"error": str(e)}

    if not question:
        return {"status": "no question detected"}

    # last 2 minutes of discussion
    recent_transcripts = get_recent_transcripts()

    conversation_context = "\n".join(
        [f'{t["speaker"]}: {t["text"]}' for t in recent_transcripts]
    )

    # Retrieve relevant chunks
    case_id = sanitize_collection_name(case_id)
    relevant_chunks = retrieve_relevant_chunks(question, case_id=case_id)

    evidence_context = "\n\n".join(relevant_chunks)

    prompt = f"""
You are an investigation assistant.

Conversation Context:
{conversation_context}

Evidence from documents:
{evidence_context}

Question:
{question}

Answer clearly for investigators.
"""

    try:
        # response = client.chat.completions.create(
        #     model="openai/gpt-oss-120b",
        #     messages=[
        #         {"role": "system", "content": "You assist investigators using available evidence."},
        #         {"role": "user", "content": prompt}
        #     ]
        # )

        # answer = response.choices[0].message.content
        answer = llm_call(prompt=prompt)
    except Exception as e:
        print("LLM error:", e)
        return {"error": str(e)}

    return {
        "question": question,
        "answer": answer,
        "retrieved_chunks": relevant_chunks
    }


def ocr_page(pdf_bytes: bytes, page_number: int) -> str:
    """
    Convert a single PDF page to image using PyMuPDF
    and extract text via Groq Vision.
    page_number is 0-indexed.
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    page = doc[page_number]

    # Render page to PNG at 150 DPI to reduce payload size
    pix = page.get_pixmap(dpi=150)
    
    # If the image is still massive, resize it to a max dimension
    max_dim = 1024
    if pix.width > max_dim or pix.height > max_dim:
        scale = max_dim / max(pix.width, pix.height)
        matrix = fitz.Matrix(scale, scale)
        pix = page.get_pixmap(matrix=matrix, dpi=150)

    image_bytes = pix.tobytes("png")
    image_base64 = base64.b64encode(image_bytes).decode()
    doc.close()

    # Send to Groq Vision
    response = client.chat.completions.create(
        model="meta-llama/llama-4-scout-17b-16e-instruct",
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": "Extract ALL text from this document image. Return only the extracted text, nothing else. Preserve the structure and formatting.",
                    },
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:image/png;base64,{image_base64}"
                        },
                    },
                ],
            }
        ],
        temperature=0.1,
        max_tokens=2048,
    )

    return response.choices[0].message.content

def extract_text_from_pdf(pdf_bytes: bytes):
    """
    Extract text from a PDF.
    Auto-detects scanned vs text-based pages.
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")

    results = []

    for i in range(len(doc)):
        page = doc[i]
        page_text = page.get_text().strip()

        if len(page_text) >= MIN_CHARS_PER_PAGE:
            # Text-based page
            print(f"  Page {i+1}: text-based ({len(page_text)} chars)")
            
            results.append({
                "page_content": page_text,

            })
        else:
            # Scanned page — run OCR via Groq
            print(f"  Page {i+1}: scanned, running Groq OCR...")
            try:
                ocr_text = ocr_page(pdf_bytes, page_number=i)
                if ocr_text and ocr_text.strip():
                        
                    results.append({
                        "page_content": ocr_text,
                    })
                else:
                    print(f"  Page {i+1}: OCR returned empty, skipping")
            except Exception as e:
                print(f"  Page {i+1}: Groq API error ({e}), skipping to save progress")

    return results

def chunk_documents(documents: list[dict]) -> list[dict]:
    """
    Split documents into smaller chunks for embedding.
    """
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
    )

    all_chunks = []

    for doc in documents:
        text_chunks = splitter.split_text(doc["page_content"])

        for chunk_text in text_chunks:
            all_chunks.append({
                "page_content": chunk_text,
            })

    return all_chunks

    

def embed_and_store(chunks: list[dict], collection, embedding_model, metadata: dict = None):
    """
    Embed chunks and add to ChromaDB in batches.
    """
    print(f"\nEmbedding {len(chunks)} chunks...")

    texts = [chunk["page_content"] for chunk in chunks]
    embeddings = embedding_model.encode(texts, batch_size=8, show_progress_bar=True)

    ids = [str(uuid.uuid4()) for _ in range(len(chunks))]

    kwargs = {
        "embeddings": embeddings.tolist(),
        "documents": texts,
        "ids": ids,
    }
    if metadata:
        kwargs["metadatas"] = [metadata] * len(chunks)

    collection.add(**kwargs)

    print(f" Added {len(chunks)} chunks to ChromaDB")


import re

def sanitize_collection_name(name: str):
    name = name.lower()
    name = re.sub(r"[^a-zA-Z0-9._-]", "-", name)
    name = name.strip("._-")
    return name

@app.post('/document-processing')
async def document_processing(
    file: UploadFile, 
    case_id: str = Form(...), 
    type: str = Form(...), 
    title: str = Form(...), 
    description: str = Form(...), 
    source: str = Form(...), 
    discoveredAt: str = Form(...)
):
    print("Loading embedding model...")

    print("Setting up ChromaDB...")
    client = chromadb.PersistentClient(path=CHROMA_DB_PATH)
    case_id = sanitize_collection_name(case_id)
    collection = client.get_or_create_collection(name=case_id)

    all_documents = []
    print(f"\nProcessing: {file.filename}")
    pdf_bytes = file.file.read()

    docs = extract_text_from_pdf(pdf_bytes)
    all_documents.extend(docs)
    chunks = chunk_documents(all_documents)

    important_chunks = []

    for chunk in chunks:
        if is_chunk_important(chunk["page_content"]):
            important_chunks.append(chunk)

    print(f"Important chunks: {len(important_chunks)} / {len(chunks)}")

    analysis_text = "\n\n".join(
    [c["page_content"] for c in important_chunks[:10]]
    )

    prompt = f""" 
    You are an investigation assistant.

        Based on the evidence below provide:

        1. Investigation Summary
        2. Key Findings
        3. Important Entities (people, organizations, locations)
        4. Timeline of major events

        Evidence:
        {analysis_text}

        Metadata:
        Description: {description}
        Source: {source}
        Discovered At: {discoveredAt}

    """
    print("Running AI analysis...")
    analysis = llm_call(prompt=prompt)
    print(analysis)

    metadata = {
        "case_id": str(case_id),
        "type": str(type),
        "title": str(title),
        "description": str(description),
        "source": str(source),
        "discoveredAt": str(discoveredAt)
    }

    embed_and_store(chunks, collection, embedding_model, metadata)

    print(f"  Extracted {len(docs)} pages")

    print(f"\nTotal pages extracted: {len(all_documents)}")
    print(f"\nDone! {len(chunks)} chunks stored in ChromaDB at '{CHROMA_DB_PATH}'")
    print(f"Collection: '{case_id}'")

    return {
        "pages": len(all_documents),
        "chunks": len(chunks),
        "analysis": analysis
    }