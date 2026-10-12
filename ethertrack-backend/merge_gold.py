import json

# Read the v2 file
with open('src/services/ai/benchmark/data/gold/gold-dataset-v2.ts', 'r') as f:
    v2_content = f.read()

# Read new examples
with open('new_examples.json', 'r') as f:
    new_examples = json.load(f)

print(f"New examples: {len(new_examples)}")

# Extract the EXAMPLES array from v2 content
start_marker = 'const EXAMPLES: GoldExample[] = ['
end_marker = '];'

start_idx = v2_content.find(start_marker)
if start_idx == -1:
    print("Could not find EXAMPLES array start")
    exit(1)

start_idx += len(start_marker)
# Find the matching closing bracket
bracket_count = 0
end_idx = start_idx
for i, char in enumerate(v2_content[start_idx:]):
    if char == '[':
        bracket_count += 1
    elif char == ']':
        bracket_count -= 1
        if bracket_count == 0:
            end_idx = start_idx + i + 1
            break

if end_idx == start_idx:
    print("Could not find matching bracket")
    exit(1)

v2_examples_str = v2_content[start_idx:end_idx]
print(f"Extracted v2 examples string length: {len(v2_examples_str)}")

# Parse the v2 examples
try:
    v2_examples = json.loads('[' + v2_examples_str + ']')
    print(f"Parsed {len(v2_examples)} v2 examples")
except json.JSONDecodeError as e:
    print(f"Failed to parse v2 examples: {e}")
    exit(1)

# Combine examples
all_examples = v2_examples + new_examples
print(f"Total examples: {len(v2_examples)} + {len(new_examples)} = {len(v2_examples) + len(new_examples)}")

# Create the v3 file content
combined_examples = v2_examples + new_examples
combined_str = json.dumps(combined_examples, indent=2)

# Replace in the v2 content
new_content = v2_content[:start_idx] + combined_str + v2_content[end_idx:]

# Update the version and description
new_content = new_content.replace(
    "version: '2.0.0'",
    "version: '3.0.0'"
)
new_content = new_content.replace(
    "Carbon AI Gold Dataset v2.0 - Initial Realistic Examples",
    "Carbon AI Gold Dataset v3.0 - Expanded Realistic Examples (22 real/adversarial + 252 synthetic)"
)
new_content = new_content.replace(
    "export { dataset as GOLD_DATASET_V2 };",
    "export { dataset as GOLD_DATASET_V3 };"
)

# Write the v3 file
with open('src/services/ai/benchmark/data/gold/gold-dataset-v3.ts', 'w') as f:
    f.write(new_content)

print("Created gold-dataset-v3.ts")

# Verify
total = len(v2_examples) + len(new_examples)
total_activities = sum(len(e['activities']) for e in v2_examples) + len(new_examples)
print(f"Total examples: {len(v2_examples)} + {len(new_examples)} = {len(v2_examples) + len(new_examples)}")
print(f"Total activities: {sum(len(e['activities']) for e in v2_examples)} + {len(new_examples)} = {sum(len(e['activities']) for e in v2_examples) + len(new_examples)}")