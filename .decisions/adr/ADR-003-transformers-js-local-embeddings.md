---
type: adr
number: 003
title: "Use Transformers.js for Local Embeddings"
status: accepted
date: 2025-12-29
authors:
  - "Accrete Team"
supersedes:
superseded_by:
tags:
  - embeddings
  - transformers-js
  - machine-learning
  - local-first
---

# ADR-003: Use Transformers.js for Local Embeddings

## Context

Accrete's semantic indexing feature (see ADR-002) requires text embeddings to convert decision record content into vectors for similarity search. The embedding generation approach directly impacts:

- **Installation experience**: Additional runtime dependencies affect `npm install` simplicity
- **Privacy**: API-based embeddings send document content to external servers
- **Offline capability**: Network dependency affects usability in air-gapped environments
- **Performance**: Model loading time and inference speed affect user experience
- **Quality**: Embedding model choice affects search relevance

**Requirements:**
- Must work offline after initial setup (local-first)
- Should not require Python or other non-Node.js runtimes (per ADR-001)
- Must produce high-quality embeddings for semantic similarity
- Should have reasonable first-run setup time (<60s)
- Model size should be acceptable for CLI tool distribution

## Decision

**We will use `@huggingface/transformers` (Transformers.js) with the `Xenova/all-MiniLM-L6-v2` model for local embedding generation.**

Key implementation details:
- Install via `npm install @huggingface/transformers`
- Use `Xenova/all-MiniLM-L6-v2` model (384 dimensions, ~25MB)
- Implement singleton pattern to avoid reloading model on each request
- Model downloads automatically on first use, then runs fully offline
- Optional OpenAI API fallback for users who prefer cloud embeddings

## Consequences

### Positive

- **Zero Python Dependency**: Transformers.js runs entirely in JavaScript/WebAssembly, maintaining our pure Node.js stack. Users need only `npm install`.
- **Offline-First**: After initial model download, all embedding generation happens locally. No network calls, no API keys required for basic usage.
- **Privacy Preserving**: Decision record content never leaves the user's machine. Important for sensitive architectural and strategic decisions.
- **Fast Inference**: The all-MiniLM-L6-v2 model is optimized for speed. After initial load (~5-10s), individual embeddings take <100ms.
- **Good Quality**: MiniLM models are proven for semantic similarity tasks, providing relevant search results for decision record queries.

### Negative

- **Initial Download**: First-time users experience a ~25MB model download. This happens once and is cached, but requires network access during setup.
- **First-Load Latency**: Loading the model into memory takes 5-10 seconds on first use in a session. Mitigated by singleton pattern for subsequent calls.
- **WebAssembly Dependency**: Relies on WASM runtime in Node.js. While well-supported, it's an additional layer compared to native bindings.
- **Model Quality Ceiling**: Local models are smaller than cloud alternatives (OpenAI, Cohere). For most decision record use cases, this is acceptable.

### Neutral

- **Model Updates**: Users would need to clear cache and re-download if we update the model version. This is infrequent and can be automated.
- **Optional Cloud Fallback**: Users can configure OpenAI embeddings if they prefer higher quality and have API access. This adds flexibility without mandating cloud dependency.

## Alternatives Considered

### Alternative 1: OpenAI Embeddings API (text-embedding-3-small)

Industry-standard cloud embedding service.

- **Pros**:
  - Higher quality embeddings (1536 dimensions)
  - No local model download
  - Consistent updates and improvements
- **Cons**:
  - **Requires API key and network access** - not offline-capable
  - **Sends document content to OpenAI** - privacy concern for sensitive decisions
  - **Per-token costs** - ongoing expense for users
  - **Latency** - network round-trip for each embedding
- **Why rejected as default**: Cloud dependency conflicts with local-first philosophy. Made available as optional fallback for users who prefer it.

### Alternative 2: Sentence Transformers (Python)

Popular Python library for embeddings, widely used in ML community.

- **Pros**:
  - Excellent model quality and selection
  - Large community and documentation
  - Direct access to latest research models
- **Cons**:
  - **Requires Python runtime** - violates ADR-001 Node.js stack decision
  - Would require users to install Python and manage virtual environments
  - Subprocess spawning or IPC adds complexity
- **Why rejected**: Python dependency fundamentally conflicts with simple `npm install` experience. Transformers.js provides equivalent models in pure JavaScript.

### Alternative 3: TensorFlow.js with Universal Sentence Encoder

Google's TensorFlow ecosystem ported to JavaScript.

- **Pros**:
  - Mature JavaScript ML framework
  - Universal Sentence Encoder is proven for semantic similarity
  - Good documentation
- **Cons**:
  - **Larger bundle size** - TensorFlow.js runtime is heavier than Transformers.js
  - Older architecture compared to transformer-based models
  - More complex API for simple embedding use case
- **Why rejected**: Transformers.js is more lightweight and provides access to modern transformer models with simpler API.

### Alternative 4: ONNX Runtime with Custom Models

Direct ONNX model execution in Node.js.

- **Pros**:
  - Maximum flexibility in model choice
  - Potentially faster inference with native bindings
- **Cons**:
  - More complex setup and model management
  - Less abstraction - manual tokenization and post-processing
  - Native binary dependencies
- **Why rejected**: Transformers.js already uses ONNX under the hood with better developer experience. Direct ONNX adds complexity without clear benefit.

## Model Selection

| Model | Dimensions | Size | Speed | Quality |
|-------|------------|------|-------|---------|
| **all-MiniLM-L6-v2** | 384 | ~25MB | Fast | Good - **Selected** |
| all-mpnet-base-v2 | 768 | ~100MB | Slower | Better |
| mxbai-embed-xsmall-v1 | 384 | ~30MB | Fast | Good |

**Rationale**: all-MiniLM-L6-v2 provides the best balance of quality, speed, and size for CLI tool distribution. The 384 dimensions are sufficient for decision record semantic similarity.

## Related Decisions

- [ADR-001](./ADR-001-cli-technology-stack.md) - Node.js/TypeScript stack that this decision aligns with
- [ADR-002](./ADR-002-lancedb-vector-database.md) - LanceDB vector database that stores these embeddings

---

## Validation Checklist

Before submitting this ADR, verify:

- [x] Title is concise and descriptive
- [x] Context explains the "why" clearly
- [x] Decision is stated in active voice
- [x] At least 2 alternatives were considered
- [x] Consequences include both positive and negative
- [x] Related decisions are linked (if applicable)
- [x] YAML frontmatter is complete
- [x] Status is set correctly (proposed/accepted)
