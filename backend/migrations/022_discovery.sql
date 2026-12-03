-- NEXI 2.0 is additive: historic quotations, contracts and their snapshots are unchanged.
CREATE TABLE discovery_template_drafts (
 template_id text PRIMARY KEY,
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 document jsonb NOT NULL,
 updated_by uuid REFERENCES usuarios(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE discovery_template_versions (
 template_id text NOT NULL,
 version integer NOT NULL CHECK (version > 0),
 document jsonb NOT NULL,
 published_by uuid REFERENCES usuarios(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(template_id,version)
);
CREATE TABLE discovery_interviews (
 id uuid PRIMARY KEY,
 title text NOT NULL,
 created_by uuid NOT NULL REFERENCES usuarios(id),
 assignee_id uuid REFERENCES usuarios(id),
 client_user_id uuid REFERENCES usuarios(id),
 client_id uuid REFERENCES clientes(id),
 template_id text NOT NULL,
 template_version integer NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
 document jsonb NOT NULL,
 idempotency_key uuid NOT NULL,
 input_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(created_by,idempotency_key),
 FOREIGN KEY(template_id,template_version) REFERENCES discovery_template_versions(template_id,version)
);
CREATE INDEX discovery_interviews_assignee ON discovery_interviews(assignee_id,updated_at DESC);
CREATE INDEX discovery_interviews_client ON discovery_interviews(client_id,updated_at DESC);
CREATE TABLE discovery_interview_versions (
 interview_id uuid NOT NULL REFERENCES discovery_interviews(id),
 revision integer NOT NULL CHECK (revision > 0),
 title text NOT NULL,
 document jsonb NOT NULL,
 actor_id uuid NOT NULL REFERENCES usuarios(id),
 reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(interview_id,revision)
);
CREATE TABLE discovery_approvals (
 id uuid PRIMARY KEY,
 interview_id uuid NOT NULL REFERENCES discovery_interviews(id),
 revision integer NOT NULL,
 title text NOT NULL,
 document jsonb NOT NULL,
 sha256 text NOT NULL,
 approved_by uuid NOT NULL REFERENCES usuarios(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(interview_id,revision),
 FOREIGN KEY(interview_id,revision) REFERENCES discovery_interview_versions(interview_id,revision)
);
CREATE TABLE discovery_ai_runs (
 id uuid PRIMARY KEY,
 interview_id uuid NOT NULL REFERENCES discovery_interviews(id),
 source_revision integer NOT NULL,
 provider text NOT NULL,
 model text NOT NULL,
 report jsonb NOT NULL,
 actor_id uuid NOT NULL REFERENCES usuarios(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE discovery_ai_reviews (
 run_id uuid NOT NULL REFERENCES discovery_ai_runs(id),
 suggestion_id text NOT NULL,
 decision text NOT NULL CHECK(decision IN ('accepted','rejected')),
 reviewed jsonb,
 actor_id uuid NOT NULL REFERENCES usuarios(id),
 interview_revision integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(run_id,suggestion_id)
);
CREATE TABLE discovery_pricing (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),
 revision integer NOT NULL DEFAULT 1,
 configuration jsonb NOT NULL DEFAULT '{}'::jsonb,
 updated_by uuid REFERENCES usuarios(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);
-- Enforce history immutability in storage as well as in HTTP handlers.
CREATE FUNCTION discovery_preserve_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Published discovery snapshots are immutable'; END;
$$;
CREATE TRIGGER discovery_published_immutable BEFORE UPDATE OR DELETE ON discovery_template_versions FOR EACH ROW EXECUTE FUNCTION discovery_preserve_snapshot();
CREATE TRIGGER discovery_versions_immutable BEFORE UPDATE OR DELETE ON discovery_interview_versions FOR EACH ROW EXECUTE FUNCTION discovery_preserve_snapshot();
CREATE TRIGGER discovery_approvals_immutable BEFORE UPDATE OR DELETE ON discovery_approvals FOR EACH ROW EXECUTE FUNCTION discovery_preserve_snapshot();
CREATE TRIGGER discovery_ai_immutable BEFORE UPDATE OR DELETE ON discovery_ai_runs FOR EACH ROW EXECUTE FUNCTION discovery_preserve_snapshot();
CREATE TRIGGER discovery_reviews_immutable BEFORE UPDATE OR DELETE ON discovery_ai_reviews FOR EACH ROW EXECUTE FUNCTION discovery_preserve_snapshot();
