-- Enable the pgvector extension to work with embedding vectors
create extension if not exists vector;

-- Create the document_chunks table
create table document_chunks (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid references resources(id) on delete cascade not null,
  content text not null,
  embedding vector(1536) not null,
  page_number integer not null
);

-- Create a function to search for documents
create or replace function match_document_chunks (
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  filter_resource_ids uuid[]
)
returns table (
  id uuid,
  resource_id uuid,
  content text,
  page_number integer,
  similarity float
)
language sql stable
as $$
  select
    document_chunks.id,
    document_chunks.resource_id,
    document_chunks.content,
    document_chunks.page_number,
    1 - (document_chunks.embedding <=> query_embedding) as similarity
  from document_chunks
  where document_chunks.resource_id = any(filter_resource_ids)
    and 1 - (document_chunks.embedding <=> query_embedding) > match_threshold
  order by document_chunks.embedding <=> query_embedding
  limit match_count;
$$;
