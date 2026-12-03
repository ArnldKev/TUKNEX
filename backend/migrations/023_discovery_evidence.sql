-- Internal, immutable interview evidence. No public/client attachment endpoint.
CREATE TABLE discovery_evidence (
 id uuid PRIMARY KEY,
 interview_id uuid NOT NULL REFERENCES discovery_interviews(id),
 question_id text NOT NULL,
 source_revision integer NOT NULL,
 filename text NOT NULL,
 mime text NOT NULL CHECK(mime IN ('application/pdf','image/png','image/jpeg')),
 byte_size integer NOT NULL CHECK(byte_size > 0 AND byte_size <= 2097152),
 sha256 text NOT NULL,
 content bytea NOT NULL,
 uploaded_by uuid NOT NULL REFERENCES usuarios(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(interview_id,source_revision) REFERENCES discovery_interview_versions(interview_id,revision),
 UNIQUE(interview_id,question_id,sha256),
 CHECK(octet_length(content)=byte_size)
);
CREATE INDEX discovery_evidence_interview ON discovery_evidence(interview_id,created_at);
CREATE TRIGGER discovery_evidence_immutable BEFORE UPDATE OR DELETE ON discovery_evidence FOR EACH ROW EXECUTE FUNCTION discovery_preserve_snapshot();
