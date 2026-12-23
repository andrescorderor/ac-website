# Contrato ICM · `flow/02_architecture` (Datos, Permisos y Contratos)

- **Inputs:** `flow/01_discovery/PRD_ALCANCE.md` y `project.manifest.json`.
- **Skill asociada:** `.agents/skills/01-architecture-clean-code/SKILL.md` y `04-security-owasp-rls/SKILL.md`.
- **Proceso:** Definir entidades de base de datos, matriz de autorización/RLS por rol/tenant, contratos API compartidos entre webs/móviles e infraestructura objetivo (cuidando costos y límites de free-tier o presupuesto del cliente).
- **Outputs:** `DATA_AND_API.md` + migraciones versionadas.
- **Check Humano:** Revisar que ninguna tabla quede sin modelo de permisos/RLS y que los contratos cubran todas las apps de `apps/`.
