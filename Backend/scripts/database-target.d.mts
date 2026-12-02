export function databaseTarget(env: NodeJS.ProcessEnv): {
  environment: 'development' | 'qa' | 'production';
  pooledKey: 'DATABASE_URL_DEV' | 'DATABASE_URL_QA' | 'DATABASE_URL_PROD';
  directKey: 'DATABASE_URL_DIRECT_DEV' | 'DATABASE_URL_DIRECT_QA' | 'DATABASE_URL_DIRECT_PROD';
};
export function databaseUrl(env: NodeJS.ProcessEnv, direct?: boolean, required?: boolean): string | undefined;
