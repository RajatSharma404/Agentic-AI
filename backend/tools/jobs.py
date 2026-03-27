import json
from database import add_job, get_user_profile

def tool_save_job(input_str: str) -> str:
    try:
        data = json.loads(input_str.strip())
        job_data = {
            "title": data.get("title", "Unknown"),
            "company": data.get("company", "Unknown"),
            "location": data.get("location", ""),
            "description": data.get("description", ""),
            "salary_range": data.get("salary", ""),
            "source_url": data.get("url", ""),
            "status": "discovered"
        }
        job_id = add_job(job_data)
        return f"Success: Job saved with ID {job_id}."
    except json.JSONDecodeError:
        return "Error: INPUT must be a valid JSON object with keys: title, company, location, description, salary, url."
    except Exception as exc:
        return f"Error saving job: {exc}"

def tool_get_profile() -> str:
    try:
        profile = get_user_profile()
        return json.dumps(profile, indent=2, ensure_ascii=False)
    except Exception as exc:
        return f"Error retrieving profile: {exc}"
