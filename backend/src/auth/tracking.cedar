permit (
    principal is User,
    action == Action::"trackTrip",
    resource is Claim
) when {
    (context.role == "volunteer" && principal == resource.volunteer) ||
    (context.role == "shelter" && principal == resource.shelter) ||
    (context.role == "provider" && principal == resource.provider)
};
