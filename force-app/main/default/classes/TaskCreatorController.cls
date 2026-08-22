/**
 * Apex controller for the taskCreator LWC.
 * Creates a Task record with the fields supplied by the component.
 */
public with sharing class TaskCreatorController {

    /**
     * Creates a Task and returns its Id.
     *
     * @param subject      Task subject (required)
     * @param status       Task status
     * @param priority     Task priority
     * @param activityDate Due date (yyyy-MM-dd)
     * @param whatId       Related-to record Id (optional)
     * @param description  Task description (optional)
     * @return             Id of the newly created Task
     */
    @AuraEnabled
    public static Id createTask(
        String subject,
        String status,
        String priority,
        String activityDate,
        String whatId,
        String description
    ) {
        if (String.isBlank(subject)) {
            throw new AuraHandledException('Subject is required.');
        }

        try {
            Task newTask = new Task(
                Subject      = subject.trim(),
                Status       = String.isNotBlank(status)   ? status   : 'Not Started',
                Priority     = String.isNotBlank(priority) ? priority : 'Normal',
                ActivityDate = String.isNotBlank(activityDate)
                                   ? Date.valueOf(activityDate)
                                   : null,
                WhatId       = String.isNotBlank(whatId) ? (Id) whatId : null,
                Description  = description
            );

            SObjectAccessDecision decision = Security.stripInaccessible(
                AccessType.CREATABLE,
                new List<Task>{ newTask }
            );
            Database.insert(decision.getRecords(), AccessLevel.USER_MODE);

            return decision.getRecords()[0].Id;

        } catch (DmlException e) {
            throw new AuraHandledException(e.getDmlMessage(0));
        } catch (AuraHandledException e) {
            throw e;
        } catch (Exception e) {
            throw new AuraHandledException(e.getMessage());
        }
    }
}
