import os
import sys
import pypdf

def extract_to_txt():
    pdf_files = [f for f in os.listdir('.') if f.endswith('.pdf')]
    print("Found PDFs:", pdf_files)
    
    with open("pdf_contents.txt", "w", encoding="utf-8") as out:
        for pdf in pdf_files:
            out.write(f"\n\n==================================================\n")
            out.write(f"FILE: {pdf}\n")
            out.write(f"==================================================\n\n")
            try:
                reader = pypdf.PdfReader(pdf)
                out.write(f"Total Pages: {len(reader.pages)}\n\n")
                for i, page in enumerate(reader.pages):
                    out.write(f"--- Page {i+1} ---\n")
                    text = page.extract_text()
                    out.write(text if text else "[No text found on this page]")
                    out.write("\n")
            except Exception as e:
                out.write(f"Error reading PDF: {str(e)}\n")
    print("Completed! Content written to pdf_contents.txt")

if __name__ == "__main__":
    extract_to_txt()
