export async function inspectRequiredSchema(db) {
    const columns = await db.query(`
    select table_name,column_name,data_type,is_nullable,column_default
    from information_schema.columns
    where table_schema=current_schema()
      and (table_name,column_name) in (
        ('assessments','active_for_students'),
        ('assessment_questions','source_question_number')
      )
    order by table_name,column_name`);
    const index = await db.query(`
    select exists(
      select 1 from pg_indexes
      where schemaname=current_schema()
        and indexname='one_active_overall_assessment_per_kind'
    ) present`);
    return { columns: columns.rows, indexPresent: index.rows[0]?.present === true };
}
export async function assertRequiredSchema(db) {
    const check = await inspectRequiredSchema(db);
    const activeColumn = check.columns.find(item => item.table_name === 'assessments' && item.column_name === 'active_for_students');
    const sourceNumberColumn = check.columns.find(item => item.table_name === 'assessment_questions' && item.column_name === 'source_question_number');
    const problems = [];
    if (!activeColumn)
        problems.push('assessments.active_for_students is missing');
    else {
        if (activeColumn.data_type !== 'boolean')
            problems.push(`assessments.active_for_students is ${activeColumn.data_type}, expected boolean`);
        if (activeColumn.is_nullable !== 'NO')
            problems.push('assessments.active_for_students must be NOT NULL');
    }
    if (!sourceNumberColumn)
        problems.push('assessment_questions.source_question_number is missing');
    else if (sourceNumberColumn.data_type !== 'smallint')
        problems.push(`assessment_questions.source_question_number is ${sourceNumberColumn.data_type}, expected smallint`);
    if (!check.indexPresent)
        problems.push('one_active_overall_assessment_per_kind index is missing');
    if (problems.length) {
        throw new Error(`Database schema is incomplete: ${problems.join('; ')}. Apply database/003_assessment_versions.sql with "npm run render:release" before starting SCISENSE.`);
    }
    return check;
}
