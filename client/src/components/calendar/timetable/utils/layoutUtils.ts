// Generate header content for each day
export const getDayHeader = (dayName: string, index: number, weekDates?: Date[], isMounted?: boolean) => {
  if (!isMounted || !weekDates) {
    return {
      dayName,
      dateDisplay: '--',
      isToday: false
    };
  }

  const date = weekDates[index];
  const today = new Date();
  const isToday = date.toDateString() === today.toDateString();

  return {
    dayName,
    dateDisplay: date.getDate().toString(),
    isToday
  };
};
