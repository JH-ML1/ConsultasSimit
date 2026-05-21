import os
import sys

def try_extract(pdf_path):
    print(f"=== Trying to extract {pdf_path} ===")
    try:
        import pypdf
        reader = pypdf.PdfReader(pdf_path)
        print("Using pypdf")
        for i in range(min(5, len(reader.pages))):
            print(f"--- Page {i+1} ---")
            print(reader.pages[i].extract_text()[:1000])
        return True
    except ImportError:
        pass

    try:
        import PyPDF2
        reader = PyPDF2.PdfReader(pdf_path)
        print("Using PyPDF2")
        for i in range(min(5, len(reader.pages))):
            print(f"--- Page {i+1} ---")
            print(reader.pages[i].extract_text()[:1000])
        return True
    except ImportError:
        pass

    try:
        import fitz # PyMuPDF
        doc = fitz.open(pdf_path)
        print("Using fitz")
        for i in range(min(5, len(doc))):
            print(f"--- Page {i+1} ---")
            print(doc[i].get_text()[:1000])
        return True
    except ImportError:
        pass

    print("No pdf extraction library available. Trying to install pypdf...")
    return False

if __name__ == "__main__":
    pdf_files = [f for f in os.listdir('.') if f.endswith('.pdf')]
    print("Found PDFs:", pdf_files)
    for pdf in pdf_files:
        if "DIALOGO" in pdf or "Resumen" in pdf or "Reglas" in pdf:
            success = try_extract(pdf)
            if not success:
                # We will install pypdf and try again
                import subprocess
                subprocess.check_call([sys.executable, "-m", "pip", "install", "pypdf"])
                try_extract(pdf)
