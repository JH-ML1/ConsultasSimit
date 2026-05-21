import csv
import json
import os

csv_path = "Historial_de_Multas_reportados_en_el_SIMIT_-_FCM_20260514.csv"

def analyze():
    if not os.path.exists(csv_path):
        print(f"Error: {csv_path} not found.")
        return

    plates = {}
    cities_raw = {}
    cities_normalized = {}
    departments = {}
    years = {}
    total_debt = 0
    total_fines_count = 0

    with open(csv_path, mode='r', encoding='utf-8') as f:
        # Detect delimiter
        sample = f.readline()
        delimiter = ';' if ';' in sample else ','
        f.seek(0)
        
        reader = csv.DictReader(f, delimiter=delimiter)
        for row in reader:
            total_fines_count += 1
            vigencia = int(row.get('VIGENCIA', 0))
            placa = row.get('PLACA', '').strip()
            fecha = row.get('FECHA_MULTA', '').strip()
            
            # Parse value
            val_str = row.get('VALOR_MULTA', '0').replace(',', '')
            if not val_str:
                val = 0.0
            else:
                try:
                    val = float(val_str)
                except ValueError:
                    val = 0.0
                    
            dept = row.get('DEPARTAMENTO', '').strip()
            city = row.get('CIUDAD', '').strip()
            pagado = row.get('PAGADO_SI_NO', '').strip().upper() == 'SI'

            # Track raw vs normalized city names
            city_upper = city.upper()
            city_norm = 'BOGOTA D.C.' if 'BOGOTA' in city_upper else city_upper
            
            cities_raw[city] = cities_raw.get(city, 0.0) + (0 if pagado else val)
            cities_normalized[city_norm] = cities_normalized.get(city_norm, 0.0) + (0 if pagado else val)
            
            departments[dept] = departments.get(dept, 0.0) + (0 if pagado else val)
            years[vigencia] = years.get(vigencia, 0) + 1
            
            if not pagado:
                total_debt += val

            # Store plate details (limit size or store all? Let's check how many plates)
            if placa not in plates:
                plates[placa] = {
                    "placa": placa,
                    "tiene_deuda_activa": False,
                    "total_deuda": 0.0,
                    "multas": []
                }
            
            plates[placa]["multas"].append({
                "vigencia": vigencia,
                "fecha_multa": fecha,
                "valor_multa": val,
                "departamento": dept,
                "ciudad": city_norm,
                "pagado": pagado
            })

    # Recalculate plates debt
    for placa, data in plates.items():
        active_debt = 0.0
        has_active = False
        for m in data["multas"]:
            if not m["pagado"]:
                active_debt += m["valor_multa"]
                has_active = True
        data["total_deuda"] = active_debt
        data["tiene_deuda_activa"] = has_active

    print(f"Total records processed: {total_fines_count}")
    print(f"Total unique plates: {len(plates)}")
    print(f"Total active debt: {total_debt}")
    
    # Sort cities and departments by debt
    top_cities_raw = sorted(cities_raw.items(), key=lambda x: x[1], reverse=True)[:15]
    top_cities_norm = sorted(cities_normalized.items(), key=lambda x: x[1], reverse=True)[:15]
    top_depts = sorted(departments.items(), key=lambda x: x[1], reverse=True)[:15]
    sorted_years = sorted(years.items())

    # Create a small database for the web frontend
    # Save a subset of plate records to prevent loading a huge file in the browser,
    # or save the top plates with most fines and a sample of other plates
    sorted_plates_by_fines = sorted(plates.items(), key=lambda x: len(x[1]["multas"]), reverse=True)
    
    # Save top 500 plates with most fines + all plates that have debts
    sample_plates = {}
    for p, d in sorted_plates_by_fines[:500]:
        sample_plates[p] = d
    
    # Add a few plates mentioned in the files
    for p in ["MIK715", "AUW697", "IBF96B", "FCW577", "EVL11D", "FOR75D"]:
        if p in plates:
            sample_plates[p] = plates[p]
            
    # Add a random selection of 500 plates with debt and 500 without debt
    import random
    random.seed(42)
    plates_with_debt = [p for p, d in plates.items() if d["tiene_deuda_activa"]]
    plates_without_debt = [p for p, d in plates.items() if not d["tiene_deuda_activa"]]
    
    for p in random.sample(plates_with_debt, min(1000, len(plates_with_debt))):
        sample_plates[p] = plates[p]
    for p in random.sample(plates_without_debt, min(1000, len(plates_without_debt))):
        sample_plates[p] = plates[p]

    summary = {
        "total_fines_count": total_fines_count,
        "total_unique_plates": len(plates),
        "total_debt": total_debt,
        "top_cities_raw": top_cities_raw,
        "top_cities_normalized": top_cities_norm,
        "top_departments": top_depts,
        "years": sorted_years,
        "sample_plates_count": len(sample_plates)
    }

    # Save outputs
    with open("summary_stats.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2, ensure_ascii=False)
        
    with open("sample_plates.json", "w", encoding="utf-8") as f:
        json.dump(sample_plates, f, indent=2, ensure_ascii=False)

    print("Generated summary_stats.json and sample_plates.json successfully!")

if __name__ == "__main__":
    analyze()
