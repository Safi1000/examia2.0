/** "IGCSE 0455 · O Level 2281" as "IGCSE 0455 and O Level 2281". */
export const articleCodes = (code: string) => code.split(/\s*·\s*/).join(", ").replace(/, ([^,]+)$/, " and $1");
