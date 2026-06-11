-- ============================================================
-- PEAKS & PLANS — Full Schema (run in Supabase SQL Editor)
-- ============================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Profiles (auto-synced with auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT NOT NULL,
  initials TEXT,
  role TEXT NOT NULL DEFAULT 'junior_architect',
  avatar_color TEXT DEFAULT '#c17f24',
  email TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add email column if it doesn't exist
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email TEXT;

CREATE TABLE IF NOT EXISTS projects (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL, location TEXT,
  color TEXT DEFAULT '#c17f24', status TEXT DEFAULT 'active',
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_members (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'junior_architect',
  can_view_financials BOOLEAN DEFAULT FALSE,
  can_view_drawings BOOLEAN DEFAULT TRUE,
  can_upload_files BOOLEAN DEFAULT FALSE,
  can_manage_tasks BOOLEAN DEFAULT FALSE,
  UNIQUE(project_id, user_id)
);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL, phase TEXT,
  priority TEXT DEFAULT 'Medium', status TEXT DEFAULT 'todo',
  assignee_id UUID REFERENCES profiles(id),
  depends_on UUID REFERENCES tasks(id),
  due_date DATE, cost_estimate TEXT, vendor TEXT,
  gantt_start INTEGER DEFAULT 0, gantt_end INTEGER DEFAULT 2,
  position INTEGER DEFAULT 0,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS checklist_items (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL, is_done BOOLEAN DEFAULT FALSE,
  done_by UUID REFERENCES profiles(id), done_at TIMESTAMPTZ,
  position INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS comments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
  author_id UUID REFERENCES profiles(id),
  body TEXT, created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS files (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  task_id UUID REFERENCES tasks(id),
  name TEXT NOT NULL, description TEXT,
  version TEXT NOT NULL DEFAULT 'R0',
  file_type TEXT, file_size TEXT,
  storage_path TEXT NOT NULL DEFAULT '',
  public_url TEXT, is_latest BOOLEAN DEFAULT TRUE,
  uploaded_by UUID REFERENCES profiles(id),
  uploaded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dprs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  task_id UUID REFERENCES tasks(id),
  site_location TEXT,
  supervisor_id UUID REFERENCES profiles(id),
  report_date DATE DEFAULT CURRENT_DATE,
  weather TEXT, notes TEXT, is_synced BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dpr_photos (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  dpr_id UUID REFERENCES dprs(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL DEFAULT '',
  public_url TEXT, caption TEXT,
  uploaded_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS materials (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL, quantity TEXT, vendor TEXT,
  cost_estimate TEXT, status TEXT DEFAULT 'pending',
  expected_dispatch TEXT, notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_log (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id),
  action TEXT NOT NULL, entity_type TEXT,
  entity_id UUID, meta JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Realtime
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE tasks;
EXCEPTION WHEN others THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE checklist_items;
EXCEPTION WHEN others THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE comments;
EXCEPTION WHEN others THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE files;
EXCEPTION WHEN others THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE activity_log;
EXCEPTION WHEN others THEN NULL; END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE materials;
EXCEPTION WHEN others THEN NULL; END $$;

-- RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE files ENABLE ROW LEVEL SECURITY;
ALTER TABLE dprs ENABLE ROW LEVEL SECURITY;
ALTER TABLE dpr_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

-- Drop old policies first (safe)
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT policyname, tablename FROM pg_policies WHERE schemaname = 'public' LOOP
    EXECUTE 'DROP POLICY IF EXISTS "' || r.policyname || '" ON ' || r.tablename;
  END LOOP;
END $$;

-- Profiles: open (needed so invite-by-email lookup works)
CREATE POLICY "profiles_select" ON profiles FOR SELECT USING (true);
CREATE POLICY "profiles_insert" ON profiles FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY "profiles_update" ON profiles FOR UPDATE USING (id = auth.uid());

-- Projects
CREATE POLICY "projects_select" ON projects FOR SELECT
  USING (id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "projects_insert" ON projects FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "projects_update" ON projects FOR UPDATE
  USING (created_by = auth.uid());
CREATE POLICY "projects_delete" ON projects FOR DELETE
  USING (created_by = auth.uid());

-- Project members
CREATE POLICY "members_select" ON project_members FOR SELECT
  USING (project_id IN (SELECT project_id FROM project_members pm2 WHERE pm2.user_id = auth.uid()));
CREATE POLICY "members_insert" ON project_members FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "members_delete" ON project_members FOR DELETE
  USING (project_id IN (SELECT project_id FROM project_members pm2 WHERE pm2.user_id = auth.uid() AND pm2.role = 'principal'));
CREATE POLICY "members_update" ON project_members FOR UPDATE
  USING (auth.uid() IS NOT NULL);

-- Tasks
CREATE POLICY "tasks_select" ON tasks FOR SELECT
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "tasks_insert" ON tasks FOR INSERT
  WITH CHECK (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "tasks_update" ON tasks FOR UPDATE
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "tasks_delete" ON tasks FOR DELETE
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));

-- Checklist
CREATE POLICY "checklist_all" ON checklist_items FOR ALL
  USING (task_id IN (SELECT t.id FROM tasks t JOIN project_members pm ON pm.project_id = t.project_id WHERE pm.user_id = auth.uid()));

-- Comments
CREATE POLICY "comments_select" ON comments FOR SELECT
  USING (task_id IN (SELECT t.id FROM tasks t JOIN project_members pm ON pm.project_id = t.project_id WHERE pm.user_id = auth.uid()));
CREATE POLICY "comments_insert" ON comments FOR INSERT WITH CHECK (author_id = auth.uid());
CREATE POLICY "comments_delete" ON comments FOR DELETE USING (author_id = auth.uid());

-- Files
CREATE POLICY "files_select" ON files FOR SELECT
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "files_insert" ON files FOR INSERT
  WITH CHECK (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "files_update" ON files FOR UPDATE
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "files_delete" ON files FOR DELETE
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));

-- DPRs
CREATE POLICY "dprs_select" ON dprs FOR SELECT
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "dprs_insert" ON dprs FOR INSERT
  WITH CHECK (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "dprs_delete" ON dprs FOR DELETE
  USING (supervisor_id = auth.uid());

-- DPR photos
CREATE POLICY "dpr_photos_select" ON dpr_photos FOR SELECT USING (true);
CREATE POLICY "dpr_photos_insert" ON dpr_photos FOR INSERT WITH CHECK (true);

-- Materials
CREATE POLICY "materials_select" ON materials FOR SELECT
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "materials_all" ON materials FOR ALL
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));

-- Activity
CREATE POLICY "activity_select" ON activity_log FOR SELECT
  USING (project_id IN (SELECT project_id FROM project_members WHERE user_id = auth.uid()));
CREATE POLICY "activity_insert" ON activity_log FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Auto-archive old file versions
CREATE OR REPLACE FUNCTION archive_old_file_versions()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE files SET is_latest = FALSE
  WHERE project_id = NEW.project_id AND name = NEW.name AND id != NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_new_file_version ON files;
CREATE TRIGGER on_new_file_version
  AFTER INSERT ON files FOR EACH ROW EXECUTE FUNCTION archive_old_file_versions();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id, full_name, initials, role, email, avatar_color)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    UPPER(LEFT(COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email), 1)),
    COALESCE(NEW.raw_user_meta_data->>'role', 'junior_architect'),
    NEW.email,
    '#c17f24'
  ) ON CONFLICT (id) DO UPDATE SET email = NEW.email;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
