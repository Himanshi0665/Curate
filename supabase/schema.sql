-- 1. Create users table
CREATE TABLE users (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS for users (No INSERT policy needed due to trigger below)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own profile" ON users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update their own profile" ON users FOR UPDATE USING (auth.uid() = id);

-- 2. Create the Trigger for automatic user row creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email)
  VALUES (new.id, new.email);
  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 3. Create goals table (Updated CHECK constraint)
CREATE TABLE goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  study_mode TEXT NOT NULL CHECK (study_mode IN ('school', 'college', 'interview')),
  academic_level INTEGER, -- Class or Semester
  exam_type TEXT,         -- Midterms, Final terms, Unit test, Midsems, Endsems
  company_name TEXT,      -- For interview mode
  deadline DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own goals" ON goals FOR ALL USING (auth.uid() = user_id);

-- 4. Create subjects table
CREATE TABLE subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID REFERENCES goals(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own subjects" ON subjects FOR ALL USING (
  EXISTS (SELECT 1 FROM goals WHERE goals.id = subjects.goal_id AND goals.user_id = auth.uid())
);

-- 5. Create resources table
CREATE TABLE resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID REFERENCES subjects(id) ON DELETE CASCADE NOT NULL,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own resources" ON resources FOR ALL USING (
  EXISTS (
    SELECT 1 FROM subjects 
    JOIN goals ON goals.id = subjects.goal_id 
    WHERE subjects.id = resources.subject_id AND goals.user_id = auth.uid()
  )
);

-- 6. Create topics table (for Phase 3)
CREATE TABLE topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id UUID REFERENCES resources(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE topics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own topics" ON topics FOR ALL USING (
  EXISTS (
    SELECT 1 FROM resources
    JOIN subjects ON subjects.id = resources.subject_id
    JOIN goals ON goals.id = subjects.goal_id
    WHERE resources.id = topics.resource_id AND goals.user_id = auth.uid()
  )
);

-- 7. Create quiz_scores table (for Phase 3)
CREATE TABLE quiz_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  topic_id UUID REFERENCES topics(id) ON DELETE CASCADE NOT NULL,
  score INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE quiz_scores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage their own quiz_scores" ON quiz_scores FOR ALL USING (
  EXISTS (
    SELECT 1 FROM topics
    JOIN resources ON resources.id = topics.resource_id
    JOIN subjects ON subjects.id = resources.subject_id
    JOIN goals ON goals.id = subjects.goal_id
    WHERE topics.id = quiz_scores.topic_id AND goals.user_id = auth.uid()
  )
);

-- 8. Storage Setup (Bucket and Policies)
INSERT INTO storage.buckets (id, name, public) VALUES ('resources', 'resources', false)
ON CONFLICT DO NOTHING;

CREATE POLICY "Users can insert their own resources" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'resources' AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can view their own resources" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'resources' AND auth.uid()::text = (storage.foldername(name))[1]
);
-- Enable the pgvector extension to work with embedding vectors
CREATE EXTENSION IF NOT EXISTS vector;

-- Create the document_chunks table
CREATE TABLE document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id UUID NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  embedding vector(1536) NOT NULL,
  page_number INTEGER NOT NULL
);

-- Create a function to search for documents
CREATE OR REPLACE FUNCTION match_document_chunks (
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  filter_resource_ids UUID[]
)
RETURNS TABLE (
  id UUID,
  resource_id UUID,
  file_name TEXT,
  content TEXT,
  page_number INTEGER,
  similarity FLOAT
)
LANGUAGE sql STABLE
AS $$
  SELECT
    dc.id,
    dc.resource_id,
    r.file_name,
    dc.content,
    dc.page_number,
    1 - (dc.embedding <=> query_embedding) as similarity
  FROM document_chunks dc
  JOIN resources r ON dc.resource_id = r.id
  WHERE dc.resource_id = ANY(filter_resource_ids)
    AND 1 - (dc.embedding <=> query_embedding) > match_threshold
  ORDER BY dc.embedding <=> query_embedding
  LIMIT match_count;
$$;
