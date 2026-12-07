-- Change the existing portal login emails while preserving account IDs,
-- passwords, citizen records, complaints, and notification ownership.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE lower(email) = 'citizen@gmail.com' AND role <> 'CITIZEN') THEN
    RAISE EXCEPTION 'citizen@gmail.com is already assigned to a non-citizen account';
  END IF;
  IF EXISTS (SELECT 1 FROM users WHERE lower(email) = 'gov@gmail.com' AND role = 'CITIZEN') THEN
    RAISE EXCEPTION 'gov@gmail.com is already assigned to a citizen account';
  END IF;
  IF EXISTS (SELECT 1 FROM users WHERE lower(email) = 'gov@gmail.com' AND email <> 'gov@gmail.com') THEN
    RAISE EXCEPTION 'gov@gmail.com is already assigned to another account';
  END IF;
END $$;

UPDATE users
SET email = 'citizen@gmail.com', updated_at = now()
WHERE lower(email) = 'aaravmr270@gmail.com' AND role = 'CITIZEN';

UPDATE users
SET email = 'gov@gmail.com', updated_at = now()
WHERE lower(email) = 'bharu1357246@gmail.com'
  AND role IN ('DEPARTMENT_OFFICIAL', 'DEPARTMENT_ADMIN', 'SYSTEM_ADMIN');

UPDATE government_allowlist
SET email = 'gov@gmail.com'
WHERE lower(email) = 'bharu1357246@gmail.com';
