from call_history import (
    start_call,
    save_message,
    log_tool,
    update_call,
    end_call
)

call_id = start_call("English")

print("Call ID:", call_id)

save_message(
    call_id,
    "customer",
    "Where is my order ORD-101?"
)

save_message(
    call_id,
    "aria",
    "Please provide the last four digits of your phone number."
)

update_call(
    call_id,
    intent="Order tracking",
    order_id="ORD-101"
)

log_tool(call_id, "get_order_details", True)

update_call(
    call_id,
    verified=True,
    resolution="Order tracking information provided"
)

end_call(
    call_id,
    "Test call for order tracking."
)

print("Call history saved successfully!")