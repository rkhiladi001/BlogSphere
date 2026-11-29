-- RK BlogSphere Phase 4
-- Read-only database structure verification

-- 1. Check relevant table columns

SELECT
    table_name,
    column_name,
    data_type,
    is_nullable

FROM information_schema.columns

WHERE table_schema = 'public'

AND table_name IN (
    'profiles',
    'notifications',
    'bookmarks',
    'comments',
    'posts'
)

ORDER BY
    table_name,
    ordinal_position;


-- 2. Check Row Level Security policies

SELECT
    schemaname,
    tablename,
    policyname,
    cmd,
    qual,
    with_check

FROM pg_policies

WHERE schemaname = 'public'

AND tablename IN (
    'profiles',
    'notifications',
    'bookmarks',
    'comments'
)

ORDER BY
    tablename,
    policyname;


-- 3. Check table foreign keys

SELECT
    tc.table_name,
    kcu.column_name,
    ccu.table_name AS referenced_table,
    ccu.column_name AS referenced_column

FROM information_schema.table_constraints AS tc

JOIN information_schema.key_column_usage AS kcu

ON tc.constraint_name = kcu.constraint_name

AND tc.constraint_schema = kcu.constraint_schema

JOIN information_schema.constraint_column_usage AS ccu

ON ccu.constraint_name = tc.constraint_name

AND ccu.constraint_schema = tc.constraint_schema

WHERE tc.constraint_type = 'FOREIGN KEY'

AND tc.table_schema = 'public'

AND tc.table_name IN (
    'profiles',
    'notifications',
    'bookmarks',
    'comments'
)

ORDER BY tc.table_name;
