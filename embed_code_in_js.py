import json
import os

def embed_resources():
    # File paths
    sql_path = "Consultas_SQL.txt"
    nosql_path = "Script_NoSQL_SIMIT.json"
    rules_path = "Reglas_de_Negocio.csv"
    resumen_path = "Resumen_NoSQL.md"
    
    # Read files
    sql_code = ""
    if os.path.exists(sql_path):
        with open(sql_path, "r", encoding="utf-8") as f:
            sql_code = f.read()
            
    nosql_code = ""
    if os.path.exists(nosql_path):
        with open(nosql_path, "r", encoding="utf-8") as f:
            nosql_code = f.read()
            
    rules_code = ""
    if os.path.exists(rules_path):
        with open(rules_path, "r", encoding="utf-8") as f:
            rules_code = f.read()
            
    resumen_code = ""
    if os.path.exists(resumen_path):
        with open(resumen_path, "r", encoding="utf-8") as f:
            resumen_code = f.read()

    # Append to data.js
    with open("data.js", "a", encoding="utf-8") as f:
        f.write("\n\n// Embedded Project Files for Code Repository View\n")
        f.write("const CODE_SQL = ")
        json.dump(sql_code, f, ensure_ascii=False)
        f.write(";\n\n")
        f.write("const CODE_NOSQL = ")
        json.dump(nosql_code, f, ensure_ascii=False)
        f.write(";\n\n")
        f.write("const CODE_RULES = ")
        json.dump(rules_code, f, ensure_ascii=False)
        f.write(";\n\n")
        f.write("const CODE_RESUMEN = ")
        json.dump(resumen_code, f, ensure_ascii=False)
        f.write(";\n")
        
    print("Embedded project files in data.js successfully!")

if __name__ == "__main__":
    embed_resources()
