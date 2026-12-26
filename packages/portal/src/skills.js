'use strict';
const skills = [
  // Languages
  'Python', 'SQL', 'JavaScript', 'TypeScript', 'Java', 'Go', 'Rust', 'C++', 'C#', 'Bash', 'Shell', 'R', 'Scala', 'HTML', 'CSS',
  // Frontend & Backend
  'React', 'Next.js', 'Node.js', 'Express', 'FastAPI', 'Django', 'Flask', 'Spring Boot', 'REST', 'REST APIs', 'GraphQL', 'gRPC',
  // Databases & Caching
  'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Amazon Redshift', 'Redshift', 'Snowflake', 'BigQuery', 'DynamoDB', 'Cassandra', 'SQLite', 'Oracle',
  // Cloud & Data Engineering
  'AWS', 'AWS S3', 'S3', 'SQS', 'SNS', 'Lambda', 'EMR', 'EC2', 'RDS', 'VPC', 'Glue', 'Athena', 'IAM',
  'Azure', 'GCP', 'Docker', 'Kubernetes', 'Terraform', 'PySpark', 'Apache Spark', 'Spark', 'Apache Airflow', 'Airflow', 'Kafka', 'Parquet', 'ETL', 'dbt',
  // Monitoring & Delivery
  'CloudWatch', 'Prometheus', 'Grafana', 'Datadog', 'Alerting', 'Log Analysis', 'Incident Investigation',
  'Git', 'GitHub', 'GitLab', 'CI/CD', 'Linux', 'Agile', 'Scrum', 'Agile/Scrum',
  // Data Analytics, Quality & Governance
  'Data Validation', 'Data Reconciliation', 'Data Profiling', 'Data Normalization', 'Exception Detection', 'Duplicate Detection', 'Data Quality',
  'Data Traceability', 'Audit History', 'Human-in-the-loop Validation', 'Entity Resolution', 'Fuzzy Matching', 'Record Comparison',
  'Precision', 'Recall', 'F1-score', 'False-positive Analysis', 'Data Governance', 'Internal Controls',
  // BI & Tools
  'Excel', 'Tableau', 'Power BI', 'Figma', 'Salesforce',
  // Domains
  'Machine Learning', 'NLP', 'Analytics', 'Product design', 'Marketing', 'Research', 'Sales',
];
function contains(text, key) {
  return (' ' + text.toLowerCase().replace(/[^\p{L}\p{N}+#./-]+/gu, ' ') + ' ').includes(
    ' ' + key.toLowerCase() + ' ',
  );
}
function extract(text) {
  const normalized = String(text || '').replace(/\.(?=\s|$)/g, ' ');
  const found = skills.filter((s) => contains(normalized, s));
  // Deduplicate case-insensitively while preserving order
  const seen = new Set();
  return found.filter((s) => {
    const k = s.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
module.exports = { extract, contains };
