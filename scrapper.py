import os
import requests
import json
import csv
import time
import signal
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

asean_dir = os.path.join(BASE_DIR, "asean")
eu_dir = os.path.join(BASE_DIR, "eu")

# List of full paths to files in asean/
asean_files = [
    os.path.join(asean_dir, f)
    for f in os.listdir(asean_dir)
    if os.path.isfile(os.path.join(asean_dir, f))
]

# List of full paths to files in eu/
eu_files = [
    os.path.join(eu_dir, f)
    for f in os.listdir(eu_dir)
    if os.path.isfile(os.path.join(eu_dir, f))
]

def load_countries():
    """Load countries data from countries.json"""
    countries_path = os.path.join(BASE_DIR, "countries.json")
    with open(countries_path, 'r') as f:
        return json.load(f)

def get_country_code(country_name, countries_data):
    """Find country code by country name"""
    for country in countries_data:
        if country["Name"].lower() == country_name.lower():
            return country["Code"]
    return None

def select_region():
    """Ask user to select a region (EU or ASEAN)"""
    while True:
        print("\nSelect the region:")
        print("1. ASEAN")
        print("2. EU")
        choice = input("Enter your choice (1 or 2): ").strip()
        
        if choice == "1":
            return "ASEAN"
        elif choice == "2":
            return "EU"
        else:
            print("Invalid choice. Please enter 1 or 2.")

def get_csv_filename(country_name):
    """Convert country name to CSV filename format"""
    # Convert to lowercase and handle special cases
    filename = country_name.lower()
    # Replace spaces and hyphens with nothing
    filename = filename.replace(" ", "").replace("-", "")
    # Handle special case: Viet Nam -> vietnam
    if filename == "vietnam":
        return "vietnam.csv"
    return f"{filename}.csv"

def get_csv_file(country_name, region):
    """Get the CSV file path for a given country and region"""
    filename = get_csv_filename(country_name)
    
    if region == "ASEAN":
        csv_path = os.path.join(asean_dir, filename)
    else:  # EU
        csv_path = os.path.join(eu_dir, filename)
    
    # Check if file exists
    if os.path.isfile(csv_path):
        return csv_path
    else:
        return None

def select_country(region, countries_data, get_csv=True):
    """List countries in the selected region and let user select one
    Args:
        region: Region name (ASEAN or EU)
        countries_data: List of country data from JSON
        get_csv: If True, also return CSV file path (default: True)
    Returns: 
        If get_csv=True: tuple of (country_name, country_code, csv_file_path) or None
        If get_csv=False: tuple of (country_name, country_code) or None"""
    if region == "ASEAN":
        countries = ['Malaysia', 'Thailand', 'Singapore', 'Viet Nam']
    else:  # EU
        countries = ['Germany', 'France', 'Italy', 'Netherlands']
    
    print(f"\nAvailable countries in {region}:")
    for idx, country in enumerate(countries, 1):
        print(f"{idx}. {country}")
    
    while True:
        try:
            choice = input(f"\nSelect a country (1-{len(countries)}): ").strip()
            choice_num = int(choice)
            
            if 1 <= choice_num <= len(countries):
                selected_country = countries[choice_num - 1]
                country_code = get_country_code(selected_country, countries_data)
                
                if country_code:
                    print(f"Selected: {selected_country} (Code: {country_code})")
                    if get_csv:
                        csv_file = get_csv_file(selected_country, region)
                        if csv_file:
                            print(f"CSV file: {csv_file}")
                        else:
                            print(f"Warning: CSV file not found for {selected_country}")
                        return (selected_country, country_code, csv_file)
                    else:
                        return (selected_country, country_code)
                else:
                    print(f"Error: Could not find code for {selected_country}")
                    return None
            else:
                print(f"Invalid choice. Please enter a number between 1 and {len(countries)}.")
        except ValueError:
            print("Invalid input. Please enter a number.")

# Headers to mimic browser requests
API_HEADERS = {
    'Accept': 'application/json, text/javascript, */*; q=0.01',
    'Accept-Encoding': 'gzip, deflate, br, zstd',
    'Accept-Language': 'en-US,en;q=0.9',
    'Connection': 'keep-alive',
    'Content-Type': 'application/json; charset=utf-8',
    'Cookie': 'ASP.NET_SessionId=yfqjjjk5wyyvavr00nkpmodm; Culture=en; PERSISTENCE-COOKIE=114118666.47873.0000; _ga=GA1.1.1435775452.1763713185; showPopup=0; MarSessionId=IVH5GITeb/buOhzB2cxZtb+hV7Pvi/UCARlo2zUwMsTwTLnn5A8g2ckYn/7fdc68vdNRZiRh6gEcxemyM39xvUnt30W85OHBvcojSeP3RTQ=; .AspNet.ApplicationCookie=JyhRhjXCV6C003ouwWqyHWSuvXwAvYy451yyt5NWOgmbBNgKhLpHc7y8H24VZo6eQQBn3QXg29GFxtr5SviZernj3NzEdwBqItdDWyy5dbVkVXlAyTLemiruXz5r7Ujgh4_VKg6HxQE0uqR07SKd5VCymf0isKsGFxtLySA0lhJw-NYGWC4ypNYdq26wHJFTeDf9JuoRkabbPcKz2I-6P7TriZRa7_4wDFYCHB9lWQYXAqu1Y-ypHF8tQGt20N7U0FVpXmNn-TVz5hxOeKQ46fxN2X476t240uw-BwL8aPCxff8irZZ6X3Lari6ZSbjAKDgTj0KpgGd4H9OD8t8hGkbLJa9xevjkEjcwYAg3TU-B4ZNE2f3SRWmAVt8uHBcqoqFXjaQHjed_wsk7X8FvCA; .ASPXAUTH=37C02818F9FA7D87156E8E6162AB405ED91D80779D0E63280550A8F5A49BD514E8AF5ABB1198028EA3E0EBF13A7B8163A94A045B8F87ACBFEA87CD50D11D9D21698891878235299E3615BC7F2B636CA9241E2FE03608CA2C02A555660BE05A40073D93AEA9E08D3020B127C0C66B1E9BCB0852790B5D74502842FCED58847095; TS01b84bf4=01aafb0fdd093283c878b29ecce03ac9311a2c1ebb24ae1d09b980290cc6f51d4bcc4587f89e826f1d1a7db2e5c6f9efb5593413f2d29d331156a303a1e5aade76eb8dc8b2f47703b1544ea5ce668761980bdfc29ffcd2ffa3e2171611dcfb597a25f7b9697c626c917f5562bab0a1f3882d62f302; _ga_4PB9L9S57N=GS2.1.s1764763861$o19$g1$t1764763864$j57$l0$h0',
    'Referer': 'https://www.macmap.org/',
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
    'X-Requested-With': 'XMLHttpRequest',
    'sec-ch-ua': '"Chromium";v="142", "Google Chrome";v="142", "Not_A Brand";v="99"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"macOS"'
}

def get_custom_duties(reporter, partner, product):
    custom_duties_url = f"https://www.macmap.org/api/results/customduties?reporter={reporter}&partner={partner}&product={product}"
    try:
        response = requests.get(custom_duties_url, headers=API_HEADERS, timeout=30)
        response.raise_for_status()
        return response.json()
    except Exception as e:
        return {"error": str(e)}

def get_ntm_measures(reporter, partner, product):
    ntm_measures_url = f"https://www.macmap.org/api/results/ntm-measures?reporter={reporter}&partner={partner}&product={product}"
    try:
        response = requests.get(ntm_measures_url, headers=API_HEADERS, timeout=30)
        response.raise_for_status()
        return response.json()
    except Exception as e:
        return {"error": str(e)}

def get_trade_remedy(reporter, partner, product):
    trade_remedy_url = f"https://www.macmap.org/api/results/traderemedy?reporter={reporter}&partner={partner}&product={product}"
    try:
        response = requests.get(trade_remedy_url, headers=API_HEADERS, timeout=30)
        response.raise_for_status()
        return response.json()
    except Exception as e:
        return {"error": str(e)}

def get_tax_report(reporter, partner, product):
    tax_report_url = f"https://www.macmap.org/api/results/taxes?reporter={reporter}&partner={partner}&product={product}"
    try:
        response = requests.get(tax_report_url, headers=API_HEADERS, timeout=30)
        response.raise_for_status()
        return response.json()
    except Exception as e:
        return {"error": str(e)}

def get_product_codes_from_csv(csv_file):
    """Extract unique product codes from the CSV file"""
    product_codes = set()
    try:
        with open(csv_file, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for row in reader:
                product_code = row.get('ProductCode', '').strip()
                if product_code:
                    product_codes.add(product_code)
    except Exception as e:
        print(f"Error reading CSV file: {e}")
        return []
    return sorted(list(product_codes))

def fetch_all_data_for_product(reporter_code, partner_code, product_code):
    """Fetch data from all 4 API endpoints for a given product code"""
    combined_data = {}
    
    try:
        print(f"  Fetching custom_duties for product {product_code}...")
        combined_data['custom_duties'] = get_custom_duties(reporter_code, partner_code, product_code)
        time.sleep(0.5)  # Small delay to avoid rate limiting
        
        print(f"  Fetching ntm_measures for product {product_code}...")
        combined_data['ntm_measures'] = get_ntm_measures(reporter_code, partner_code, product_code)
        time.sleep(0.5)
        
        print(f"  Fetching trade_remedy for product {product_code}...")
        combined_data['trade_remedy'] = get_trade_remedy(reporter_code, partner_code, product_code)
        time.sleep(0.5)
        
        print(f"  Fetching tax_report for product {product_code}...")
        combined_data['tax_report'] = get_tax_report(reporter_code, partner_code, product_code)
        time.sleep(0.5)
        
    except Exception as e:
        print(f"  Error fetching data for product {product_code}: {e}")
        combined_data['error'] = str(e)
    
    return combined_data

def save_results_to_file(all_results, output_path, is_partial=False):
    """Save results to JSON file"""
    try:
        with open(output_path, 'w', encoding='utf-8') as f:
            json.dump(all_results, f, indent=2, ensure_ascii=False)
        status = "partial" if is_partial else "complete"
        print(f"\nSuccessfully saved {len(all_results)} product results ({status}) to {os.path.basename(output_path)}")
        return True
    except Exception as e:
        print(f"Error saving JSON file: {e}")
        return False

def process_csv_and_save_results(reporter_csv, reporter_code, partner_code, reporter_name, partner_name):
    """Process CSV file, fetch data for each product, and save to JSON file"""
    print(f"\nReading CSV file: {reporter_csv}")
    product_codes = get_product_codes_from_csv(reporter_csv)
    
    if not product_codes:
        print("No product codes found in CSV file.")
        return
    
    print(f"Found {len(product_codes)} unique product codes.")
    
    # Create output filename: reporter-partner.json
    output_filename = f"{reporter_name.lower().replace(' ', '-')}-{partner_name.lower().replace(' ', '-')}.json"
    output_path = os.path.join(BASE_DIR, output_filename)
    
    # Dictionary to store all results
    all_results = {}
    
    # Flag to track if we should continue
    cancelled = False
    
    def signal_handler(sig, frame):
        """Handle Ctrl+C gracefully"""
        nonlocal cancelled
        print("\n\n" + "=" * 50)
        print("CANCELLATION REQUESTED")
        print("=" * 50)
        cancelled = True
    
    # Register signal handler for Ctrl+C
    signal.signal(signal.SIGINT, signal_handler)
    
    # Process each product code
    total_products = len(product_codes)
    save_interval = 10  # Save every 10 products
    
    try:
        for idx, product_code in enumerate(product_codes, 1):
            if cancelled:
                print(f"\nCancelled at product {idx-1}/{total_products}")
                break
            
            print(f"\n[{idx}/{total_products}] Processing product code: {product_code}")
            all_results[product_code] = fetch_all_data_for_product(reporter_code, partner_code, product_code)
            
            # Periodic save every N products (in case of unexpected interruption)
            if idx % save_interval == 0:
                print(f"  Auto-saving progress ({idx} products processed)...")
                save_results_to_file(all_results, output_path, is_partial=True)
        
        # Final save
        if cancelled:
            print(f"\nSaving partial results ({len(all_results)} products)...")
            save_results_to_file(all_results, output_path, is_partial=True)
            print(f"\nPartial results saved. You can resume later by running the script again.")
        else:
            print(f"\nSaving complete results...")
            save_results_to_file(all_results, output_path, is_partial=False)
            
    except KeyboardInterrupt:
        print("\n\n" + "=" * 50)
        print("KEYBOARD INTERRUPT - SAVING PARTIAL RESULTS")
        print("=" * 50)
        if all_results:
            save_results_to_file(all_results, output_path, is_partial=True)
            print(f"\nPartial results saved: {len(all_results)} products")
        else:
            print("\nNo results to save.")
        sys.exit(0)
    except Exception as e:
        print(f"\nUnexpected error: {e}")
        if all_results:
            print("Attempting to save partial results...")
            save_results_to_file(all_results, output_path, is_partial=True)
        raise

# Just to see the result when you run scrapper.py
if __name__ == "__main__":
    # Load countries data
    countries_data = load_countries()
    
    print("=" * 50)
    print("Trade Data Scraper")
    print("=" * 50)
    
    # Select Reporter
    print("\n--- SELECT REPORTER ---")
    reporter_region = select_region()
    reporter_result = select_country(reporter_region, countries_data)
    
    if not reporter_result:
        print("Error: Could not get reporter code. Exiting.")
        exit(1)
    
    reporter_name, reporter_code, reporter_csv = reporter_result
    
    # Select Partner
    print("\n--- SELECT PARTNER ---")
    partner_region = select_region()
    partner_result = select_country(partner_region, countries_data, get_csv=False)
    
    if not partner_result:
        print("Error: Could not get partner code. Exiting.")
        exit(1)
    
    partner_name, partner_code = partner_result
    
    # Store partner information
    partner_info = {
        'name': partner_name,
        'code': partner_code,
        'region': partner_region
    }
    
    # Store reporter information
    reporter_info = {
        'name': reporter_name,
        'code': reporter_code,
        'region': reporter_region,
        'csv_file': reporter_csv
    }
    
    print("\n" + "=" * 50)
    print("SELECTION SUMMARY")
    print("=" * 50)
    print(f"Reporter:")
    print(f"  Country: {reporter_name}")
    print(f"  Code: {reporter_code}")
    print(f"  Region: {reporter_region}")
    print(f"  CSV File: {reporter_csv}")
    print(f"\nPartner:")
    print(f"  Country: {partner_info['name']}")
    print(f"  Code: {partner_info['code']}")
    print(f"  Region: {partner_info['region']}")
    print("=" * 50)
    
    # Process CSV and fetch data for all products
    print("\n" + "=" * 50)
    print("PROCESSING CSV AND FETCHING DATA")
    print("=" * 50)
    process_csv_and_save_results(
        reporter_csv, 
        reporter_code, 
        partner_code, 
        reporter_name, 
        partner_name
    )
    
    print("\n" + "=" * 50)
    print("PROCESSING COMPLETE")
    print("=" * 50)


